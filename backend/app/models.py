from datetime import datetime, timezone

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import JSON

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(80), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    role: Mapped[str] = mapped_column(String(40), default="admin", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    rate_snapshots = relationship("RateSnapshot", back_populates="creator")


class RateSnapshot(Base):
    __tablename__ = "rate_snapshots"
    __table_args__ = (
        CheckConstraint("gold_24k_per_10g > 0", name="gold_24k_positive"),
        CheckConstraint("silver_per_kg > 0", name="silver_positive"),
        CheckConstraint("gst_percentage >= 0", name="gst_non_negative"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source: Mapped[str] = mapped_column(String(40), default="Manual", nullable=False)
    gold_24k_per_10g: Mapped[float] = mapped_column(Numeric(18, 4), nullable=False)
    silver_per_kg: Mapped[float] = mapped_column(Numeric(18, 4), nullable=False)
    gold_premium_per_10g: Mapped[float] = mapped_column(Numeric(18, 4), default=0, nullable=False)
    gold_margin_per_10g: Mapped[float] = mapped_column(Numeric(18, 4), default=0, nullable=False)
    gold_buy_spread_per_10g: Mapped[float] = mapped_column(Numeric(18, 4), default=0, nullable=False)
    gold_sell_spread_per_10g: Mapped[float] = mapped_column(Numeric(18, 4), default=0, nullable=False)
    silver_premium_per_kg: Mapped[float] = mapped_column(Numeric(18, 4), default=0, nullable=False)
    silver_margin_per_kg: Mapped[float] = mapped_column(Numeric(18, 4), default=0, nullable=False)
    silver_buy_spread_per_kg: Mapped[float] = mapped_column(Numeric(18, 4), default=0, nullable=False)
    silver_sell_spread_per_kg: Mapped[float] = mapped_column(Numeric(18, 4), default=0, nullable=False)
    gst_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    gst_percentage: Mapped[float] = mapped_column(Numeric(8, 4), default=3, nullable=False)
    validity_minutes: Mapped[int] = mapped_column(Integer, default=60, nullable=False)
    valid_until: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    creator = relationship("User", back_populates="rate_snapshots")


class PurityRule(Base):
    __tablename__ = "purity_rules"
    __table_args__ = (
        CheckConstraint("factor > 0 AND factor <= 1", name="factor_range"),
        CheckConstraint("karat > 0 AND karat <= 24", name="karat_range"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    karat: Mapped[int] = mapped_column(Integer, nullable=False)
    factor: Mapped[float] = mapped_column(Numeric(8, 6), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class Setting(Base):
    __tablename__ = "settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    key: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    value: Mapped[str] = mapped_column(Text, nullable=False)
    updated_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class RateLock(Base):
    __tablename__ = "rate_locks"
    __table_args__ = (
        CheckConstraint("locked_rate_per_gram > 0", name="locked_rate_positive"),
        CheckConstraint("quantity_grams > 0", name="quantity_positive"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    customer_name: Mapped[str] = mapped_column(String(160), nullable=False)
    customer_mobile: Mapped[str] = mapped_column(String(40), nullable=False)
    metal: Mapped[str] = mapped_column(String(40), nullable=False)
    purity: Mapped[str | None] = mapped_column(String(40), nullable=True)
    locked_rate_per_gram: Mapped[float] = mapped_column(Numeric(18, 4), nullable=False)
    quantity_grams: Mapped[float] = mapped_column(Numeric(18, 4), nullable=False)
    total_estimated_value: Mapped[float] = mapped_column(Numeric(18, 4), nullable=False)
    valid_until: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="active", nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    action: Mapped[str] = mapped_column(String(80), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(80), nullable=False)
    entity_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    old_value: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    new_value: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    ip_address: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
