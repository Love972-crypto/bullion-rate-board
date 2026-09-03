import asyncio
import random
from datetime import datetime, timedelta, timezone

from app.database import SessionLocal
from app.models import RateSnapshot
from app.routers.rates import current_rate_payload
from app.services.audit import add_audit_log
from app.services.calculations import snapshot_dict
from app.services.settings import get_settings_dict
from app.services.websocket import manager

DEFAULT_MOCK_FEED_INTERVAL_SECONDS = 30
MIN_MOCK_FEED_INTERVAL_SECONDS = 5
MAX_VALIDITY_MINUTES = 10080


def truthy(value: str | None) -> bool:
    return str(value or "").strip().lower() in {"1", "true", "yes", "on"}


def int_setting(settings: dict[str, str], key: str, default: int, *, minimum: int, maximum: int | None = None) -> int:
    try:
        value = int(str(settings.get(key, default)).strip())
    except (TypeError, ValueError):
        value = default
    value = max(value, minimum)
    if maximum is not None:
        value = min(value, maximum)
    return value


def should_auto_apply_mock_feed(settings: dict[str, str]) -> bool:
    return truthy(settings.get("mock_feed_enabled")) and truthy(settings.get("mock_feed_auto_apply"))


def make_mock_snapshot(latest: RateSnapshot, settings: dict[str, str]) -> RateSnapshot:
    gold_delta = random.uniform(-80, 80)
    silver_delta = random.uniform(-120, 120)
    validity_minutes = int_setting(
        settings,
        "default_validity_minutes",
        latest.validity_minutes,
        minimum=1,
        maximum=MAX_VALIDITY_MINUTES,
    )
    return RateSnapshot(
        source="Mock API",
        gold_24k_per_10g=max(float(latest.gold_24k_per_10g) + gold_delta, 1),
        silver_per_kg=max(float(latest.silver_per_kg) + silver_delta, 1),
        gold_premium_per_10g=latest.gold_premium_per_10g,
        gold_margin_per_10g=latest.gold_margin_per_10g,
        gold_buy_spread_per_10g=latest.gold_buy_spread_per_10g,
        gold_sell_spread_per_10g=latest.gold_sell_spread_per_10g,
        silver_premium_per_kg=latest.silver_premium_per_kg,
        silver_margin_per_kg=latest.silver_margin_per_kg,
        silver_buy_spread_per_kg=latest.silver_buy_spread_per_kg,
        silver_sell_spread_per_kg=latest.silver_sell_spread_per_kg,
        gst_enabled=latest.gst_enabled,
        gst_percentage=latest.gst_percentage,
        validity_minutes=validity_minutes,
        valid_until=datetime.now(timezone.utc) + timedelta(minutes=validity_minutes),
        notes="Mock feed auto-applied movement",
        created_by=latest.created_by,
    )


async def mock_feed_loop() -> None:
    while True:
        interval = DEFAULT_MOCK_FEED_INTERVAL_SECONDS
        payload_to_broadcast: dict | None = None
        try:
            with SessionLocal() as db:
                settings = get_settings_dict(db)
                interval = int_setting(
                    settings,
                    "mock_feed_interval_seconds",
                    DEFAULT_MOCK_FEED_INTERVAL_SECONDS,
                    minimum=MIN_MOCK_FEED_INTERVAL_SECONDS,
                )
                if should_auto_apply_mock_feed(settings):
                    latest = db.query(RateSnapshot).order_by(RateSnapshot.created_at.desc(), RateSnapshot.id.desc()).first()
                    if latest is not None:
                        snapshot = make_mock_snapshot(latest, settings)
                        db.add(snapshot)
                        db.flush()
                        add_audit_log(
                            db,
                            action="rate_update",
                            entity_type="rate_snapshot",
                            entity_id=snapshot.id,
                            old_value=snapshot_dict(latest),
                            new_value=snapshot_dict(snapshot),
                        )
                        db.commit()
                        payload_to_broadcast = current_rate_payload(db)
        except Exception:
            pass
        if payload_to_broadcast is not None:
            await manager.broadcast(payload_to_broadcast)
        await asyncio.sleep(interval)
