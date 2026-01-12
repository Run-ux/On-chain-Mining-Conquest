from sqlalchemy import Column, DateTime, Integer, String, BigInteger, func
from .db import Base


class MineEvent(Base):
    __tablename__ = "mine_events"

    id = Column(Integer, primary_key=True)
    tx_hash = Column(String(66), nullable=True, index=True)
    event_type = Column(String(32), nullable=False)
    mine_id = Column(Integer, nullable=False, index=True)
    actor = Column(String(42), nullable=True, index=True)
    owner = Column(String(42), nullable=True, index=True)
    amount_wei = Column(BigInteger, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class PlayerStat(Base):
    __tablename__ = "players"

    id = Column(Integer, primary_key=True)
    address = Column(String(42), unique=True, index=True, nullable=False)
    total_minted = Column(BigInteger, nullable=False, default=0)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
