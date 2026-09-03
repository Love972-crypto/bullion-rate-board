from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models import PurityRule, RateSnapshot, Setting, User
from app.security import hash_password


DEFAULT_SETTINGS = {
    "store_name": "Sunaar Jewellery",
    "display_title": "Sunaar Jewellery Store Rate Board",
    "currency_symbol": "Rs. ",
    "default_validity_minutes": "60",
    "rate_source": "Manual",
    "mock_feed_enabled": "false",
    "mock_feed_auto_apply": "false",
    "mock_feed_interval_seconds": "30",
    "fyers_feed_enabled": "false",
    "fyers_auto_apply": "false",
    "fyers_refresh_interval_seconds": "60",
    "fyers_gold_symbol": "",
    "fyers_silver_symbol": "",
    "fyers_gold_ltp_to_10g_multiplier": "1",
    "fyers_silver_ltp_to_kg_multiplier": "1",
    "customer_disclaimer": "Rates are indicative and subject to final billing, purity, making charges, wastage, taxes, and showroom approval.",
    "theme": "dark-gold",
    "gst_percentage": "3",
}


DEFAULT_PURITY_RULES = [
    {"name": "24K", "karat": 24, "factor": 1.000, "sort_order": 1},
    {"name": "22K", "karat": 22, "factor": 0.916, "sort_order": 2},
    {"name": "18K", "karat": 18, "factor": 0.750, "sort_order": 3},
    {"name": "14K", "karat": 14, "factor": 0.585, "sort_order": 4},
]


def seed_defaults(db: Session) -> None:
    admin = db.query(User).filter(User.username == "admin").first()
    if admin is None:
        db.add(
            User(
                username="admin",
                password_hash=hash_password("admin123"),
                full_name="Default Admin",
                role="admin",
                must_change_password=True,
            )
        )

    for row in DEFAULT_PURITY_RULES:
        exists = db.query(PurityRule).filter(PurityRule.name == row["name"]).first()
        if exists is None:
            db.add(PurityRule(**row, is_active=True))

    for key, value in DEFAULT_SETTINGS.items():
        exists = db.query(Setting).filter(Setting.key == key).first()
        if exists is None:
            db.add(Setting(key=key, value=value))

    db.commit()


def seed_sample_rate(db: Session) -> None:
    latest = db.query(RateSnapshot).first()
    admin = db.query(User).filter(User.username == "admin").first()
    if latest is None:
        db.add(
            RateSnapshot(
                source="Manual",
                gold_24k_per_10g=72000,
                silver_per_kg=92000,
                gold_premium_per_10g=250,
                gold_margin_per_10g=400,
                gold_buy_spread_per_10g=350,
                gold_sell_spread_per_10g=150,
                silver_premium_per_kg=500,
                silver_margin_per_kg=800,
                silver_buy_spread_per_kg=1000,
                silver_sell_spread_per_kg=300,
                gst_enabled=True,
                gst_percentage=3,
                validity_minutes=60,
                valid_until=datetime.now(timezone.utc) + timedelta(minutes=60),
                notes="Initial sample showroom rate",
                created_by=admin.id if admin else None,
            )
        )
        db.commit()
