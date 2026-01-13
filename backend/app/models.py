from sqlalchemy import Column, DateTime, Integer, String, Numeric, func
from .db import Base


class MineEvent(Base):
    __tablename__ = "mine_events"

    id = Column(Integer, primary_key=True)
    tx_hash = Column(String(66), nullable=True, index=True)
    event_type = Column(String(32), nullable=False)
    mine_id = Column(Integer, nullable=False, index=True)
    actor = Column(String(42), nullable=True, index=True)
    owner = Column(String(42), nullable=True, index=True)
    # 注意：链上金额（wei / 18位精度 token）很容易超过 MySQL BIGINT(9e18) 上限。
    # 用 DECIMAL(65,0) 存整数，避免溢出。
    amount_wei = Column(Numeric(65, 0), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class PlayerStat(Base):
    __tablename__ = "players"

    id = Column(Integer, primary_key=True)
    address = Column(String(42), unique=True, index=True, nullable=False)
    total_minted = Column(Numeric(65, 0), nullable=False, default=0)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
