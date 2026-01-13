import os
from decimal import Decimal, InvalidOperation
from datetime import datetime, timedelta
from typing import Optional

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session
from sqlalchemy import func, text

from .db import Base, engine, get_db
from .models import MineEvent, PlayerStat

app = FastAPI(title="On-chain Mining Conquest API")


def _to_decimal_int(value: object) -> Optional[Decimal]:
    if value is None:
        return None
    if isinstance(value, Decimal):
        return value
    if isinstance(value, int):
        return Decimal(value)
    s = str(value).strip()
    if s == "":
        return None
    # 只接受整数（wei / token 最终都按整数存）
    if s.startswith("+"):
        s = s[1:]
    if s.startswith("-"):
        raise ValueError("amount_wei must be non-negative")
    if not s.isdigit():
        raise ValueError("amount_wei must be an integer string")
    try:
        return Decimal(s)
    except InvalidOperation as e:
        raise ValueError("amount_wei invalid") from e


def _parse_cors_origins(raw: str) -> list[str]:
    parts = [p.strip() for p in (raw or "").split(",")]
    return [p for p in parts if p]


_cors_origins = _parse_cors_origins(
    os.getenv("CORS_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173")
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


MINTED_EVENT_TYPES = {"Claimed", "Withdrawn", "MineContestedReward"}


@app.on_event("startup")
def on_startup():
    try:
        Base.metadata.create_all(bind=engine)

        # 轻量迁移：把旧版本的 BIGINT 列改为 DECIMAL，避免金额溢出导致写入失败。
        # 没有引入 Alembic，因此在启动时尽量自动修复常见 schema 问题。
        if engine.dialect.name == "mysql":
            with engine.begin() as conn:
                try:
                    conn.execute(text("ALTER TABLE mine_events MODIFY amount_wei DECIMAL(65,0) NULL"))
                except Exception:
                    pass
                try:
                    conn.execute(text("ALTER TABLE players MODIFY total_minted DECIMAL(65,0) NOT NULL DEFAULT 0"))
                except Exception:
                    pass
    except OperationalError as e:
        # 常见情况：Ubuntu/Debian 上 MySQL 的 root 账号默认使用 auth_socket，
        # 导致通过 PyMySQL 的用户名/密码方式连接会报 1698。
        msg = (
            "数据库连接失败（MySQL）。\n"
            "建议做法：创建一个专用的 MySQL 用户用于应用连接，不要用 root。\n"
            "示例（在终端执行 sudo mysql 后）：\n"
            "  CREATE DATABASE onchain_mining_conquest CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;\n"
            "  CREATE USER 'omc'@'localhost' IDENTIFIED BY '<YOUR_PASSWORD>';\n"
            "  GRANT ALL PRIVILEGES ON onchain_mining_conquest.* TO 'omc'@'localhost';\n"
            "  FLUSH PRIVILEGES;\n"
            "然后设置连接串（可放在 backend/.env 或导出环境变量）：\n"
            "  DATABASE_URL=mysql+pymysql://omc:<YOUR_PASSWORD>@127.0.0.1:3306/onchain_mining_conquest?charset=utf8mb4\n"
            "原始错误："
            + str(e)
        )
        raise RuntimeError(msg) from e


class SyncEventIn(BaseModel):
    tx_hash: Optional[str] = None
    event_type: str
    mine_id: int
    actor: Optional[str] = None
    owner: Optional[str] = None
    # 可能超过 JS safe integer / MySQL BIGINT，上报时允许字符串
    amount_wei: Optional[str] = None


@app.get("/leaderboard")
def leaderboard(db: Session = Depends(get_db)):
    rows = db.query(PlayerStat).order_by(PlayerStat.total_minted.desc()).limit(50).all()
    return [
        {
            "address": r.address,
            "total_minted": str(r.total_minted or 0),
        }
        for r in rows
    ]


@app.get("/mines/history")
def mines_history(mine_id: Optional[int] = None, limit: int = 100, db: Session = Depends(get_db)):
    q = db.query(MineEvent).order_by(MineEvent.id.desc())
    if mine_id is not None:
        q = q.filter(MineEvent.mine_id == mine_id)
    rows = q.limit(min(500, max(1, limit))).all()
    return [
        {
            "id": r.id,
            "tx_hash": r.tx_hash,
            "event_type": r.event_type,
            "mine_id": r.mine_id,
            "actor": r.actor,
            "owner": r.owner,
            "amount_wei": str(r.amount_wei) if r.amount_wei is not None else None,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@app.post("/sync/event")
def sync_event(payload: SyncEventIn, db: Session = Depends(get_db)):
    amount = _to_decimal_int(payload.amount_wei)
    ev = MineEvent(
        tx_hash=payload.tx_hash,
        event_type=payload.event_type,
        mine_id=payload.mine_id,
        actor=payload.actor,
        owner=payload.owner,
        amount_wei=amount,
    )
    db.add(ev)

    if payload.owner:
        stat = db.query(PlayerStat).filter(PlayerStat.address == payload.owner).one_or_none()
        if stat is None:
            stat = PlayerStat(address=payload.owner, total_minted=0)
            db.add(stat)
        if payload.event_type in MINTED_EVENT_TYPES and amount is not None:
            stat.total_minted = (stat.total_minted or 0) + amount

    db.commit()
    db.refresh(ev)
    return {"ok": True, "id": ev.id}


@app.get("/players/{address}/stats")
def player_stats(
    address: str,
    hours: int = 24,
    limit: int = 50,
    db: Session = Depends(get_db),
):
    addr = (address or "").strip()
    if not addr:
        return {"error": "address required"}

    hours = max(0, min(24 * 365, int(hours)))
    limit = min(200, max(1, int(limit)))

    stat = db.query(PlayerStat).filter(func.lower(PlayerStat.address) == addr.lower()).one_or_none()
    total_minted = str(stat.total_minted or 0) if stat else "0"

    since = datetime.utcnow() - timedelta(hours=hours)
    minted_recent = (
        db.query(func.coalesce(func.sum(MineEvent.amount_wei), 0))
        .filter(func.lower(MineEvent.owner) == addr.lower())
        .filter(MineEvent.event_type.in_(sorted(MINTED_EVENT_TYPES)))
        .filter(MineEvent.amount_wei.isnot(None))
        .filter(MineEvent.created_at >= since)
        .scalar()
    )

    events = (
        db.query(MineEvent)
        .filter(
            (func.lower(MineEvent.owner) == addr.lower())
            | (func.lower(MineEvent.actor) == addr.lower())
        )
        .order_by(MineEvent.id.desc())
        .limit(limit)
        .all()
    )

    return {
        "address": addr,
        "total_minted": total_minted,
        "minted_recent": str(minted_recent or 0),
        "hours": hours,
        "events": [
            {
                "id": e.id,
                "tx_hash": e.tx_hash,
                "event_type": e.event_type,
                "mine_id": e.mine_id,
                "actor": e.actor,
                "owner": e.owner,
                "amount_wei": str(e.amount_wei) if e.amount_wei is not None else None,
                "created_at": e.created_at,
            }
            for e in events
        ],
    }
