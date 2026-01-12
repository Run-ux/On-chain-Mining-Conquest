from typing import Optional

from fastapi import Depends, FastAPI
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .db import Base, engine, get_db
from .models import MineEvent, PlayerStat

app = FastAPI(title="On-chain Mining Conquest API")


@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)


class SyncEventIn(BaseModel):
    tx_hash: Optional[str] = None
    event_type: str
    mine_id: int
    actor: Optional[str] = None
    owner: Optional[str] = None
    amount_wei: Optional[int] = None


@app.get("/leaderboard")
def leaderboard(db: Session = Depends(get_db)):
    rows = db.query(PlayerStat).order_by(PlayerStat.total_minted.desc()).limit(50).all()
    return [
        {
            "address": r.address,
            "total_minted": r.total_minted,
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
            "amount_wei": r.amount_wei,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@app.post("/sync/event")
def sync_event(payload: SyncEventIn, db: Session = Depends(get_db)):
    ev = MineEvent(
        tx_hash=payload.tx_hash,
        event_type=payload.event_type,
        mine_id=payload.mine_id,
        actor=payload.actor,
        owner=payload.owner,
        amount_wei=payload.amount_wei,
    )
    db.add(ev)

    if payload.owner:
        stat = db.query(PlayerStat).filter(PlayerStat.address == payload.owner).one_or_none()
        if stat is None:
            stat = PlayerStat(address=payload.owner, total_minted=0)
            db.add(stat)
        if payload.event_type in {"Claimed", "Withdrawn", "MineContested"} and payload.amount_wei:
            stat.total_minted += int(payload.amount_wei)

    db.commit()
    db.refresh(ev)
    return {"ok": True, "id": ev.id}
