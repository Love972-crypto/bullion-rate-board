from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Iterable

from app.models import PurityRule, RateSnapshot


def money(value: float) -> float:
    return float(Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def dec(value: Any) -> Decimal:
    return Decimal(str(value))


def calculate_gst(rate: float, gst_percentage: float) -> dict[str, float]:
    gst_amount = money(dec(rate) * dec(gst_percentage) / Decimal("100"))
    return {"gst_amount": gst_amount, "gst_inclusive_rate": money(dec(rate) + dec(gst_amount))}


def calculate_gold_rates(snapshot: RateSnapshot, purity_rules: Iterable[PurityRule]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for rule in sorted([r for r in purity_rules if r.is_active], key=lambda r: (r.sort_order, -r.karat)):
        purity_rate_per_10g = money(dec(snapshot.gold_24k_per_10g) * dec(rule.factor))
        purity_rate_per_gram = money(purity_rate_per_10g / 10)
        market_rate_per_10g = money(dec(purity_rate_per_10g) + dec(snapshot.gold_premium_per_10g))
        sell_rate_per_10g = money(
            dec(market_rate_per_10g)
            + dec(snapshot.gold_margin_per_10g)
            + dec(snapshot.gold_sell_spread_per_10g)
        )
        buy_rate_per_10g = money(dec(market_rate_per_10g) - dec(snapshot.gold_buy_spread_per_10g))
        gst = calculate_gst(sell_rate_per_10g, snapshot.gst_percentage) if snapshot.gst_enabled else {
            "gst_amount": 0,
            "gst_inclusive_rate": sell_rate_per_10g,
        }
        rows.append(
            {
                "metal": "gold",
                "name": rule.name,
                "karat": rule.karat,
                "factor": float(rule.factor),
                "raw_base_rate_per_10g": money(snapshot.gold_24k_per_10g),
                "purity_rate_per_10g": purity_rate_per_10g,
                "purity_rate_per_gram": purity_rate_per_gram,
                "market_rate_per_10g": market_rate_per_10g,
                "market_rate_per_gram": money(market_rate_per_10g / 10),
                "buy_rate_per_10g": buy_rate_per_10g,
                "buy_rate_per_gram": money(buy_rate_per_10g / 10),
                "sell_rate_per_10g": sell_rate_per_10g,
                "sell_rate_per_gram": money(sell_rate_per_10g / 10),
                "gst_amount_per_10g": gst["gst_amount"],
                "gst_inclusive_sell_rate_per_10g": gst["gst_inclusive_rate"],
                "gst_inclusive_sell_rate_per_gram": money(gst["gst_inclusive_rate"] / 10),
            }
        )
    return rows


def calculate_silver_rates(snapshot: RateSnapshot) -> dict[str, Any]:
    base_per_kg = money(snapshot.silver_per_kg)
    base_per_gram = money(base_per_kg / 1000)
    market_per_kg = money(dec(snapshot.silver_per_kg) + dec(snapshot.silver_premium_per_kg))
    sell_per_kg = money(
        dec(market_per_kg)
        + dec(snapshot.silver_margin_per_kg)
        + dec(snapshot.silver_sell_spread_per_kg)
    )
    buy_per_kg = money(dec(market_per_kg) - dec(snapshot.silver_buy_spread_per_kg))
    gst = calculate_gst(sell_per_kg, snapshot.gst_percentage) if snapshot.gst_enabled else {
        "gst_amount": 0,
        "gst_inclusive_rate": sell_per_kg,
    }
    return {
        "metal": "silver",
        "raw_base_rate_per_kg": base_per_kg,
        "raw_base_rate_per_gram": base_per_gram,
        "raw_base_rate_per_10g": money(base_per_kg / 100),
        "market_rate_per_kg": market_per_kg,
        "market_rate_per_gram": money(market_per_kg / 1000),
        "market_rate_per_10g": money(market_per_kg / 100),
        "buy_rate_per_kg": buy_per_kg,
        "buy_rate_per_gram": money(buy_per_kg / 1000),
        "buy_rate_per_10g": money(buy_per_kg / 100),
        "sell_rate_per_kg": sell_per_kg,
        "sell_rate_per_gram": money(sell_per_kg / 1000),
        "sell_rate_per_10g": money(sell_per_kg / 100),
        "gst_amount_per_kg": gst["gst_amount"],
        "gst_inclusive_sell_rate_per_kg": gst["gst_inclusive_rate"],
        "gst_inclusive_sell_rate_per_gram": money(gst["gst_inclusive_rate"] / 1000),
        "gst_inclusive_sell_rate_per_10g": money(gst["gst_inclusive_rate"] / 100),
    }


def calculate_rate_lock_total(locked_rate_per_gram: float, quantity_grams: float) -> float:
    return money(dec(locked_rate_per_gram) * dec(quantity_grams))


def calculate_rate_response(snapshot: RateSnapshot | None, purity_rules: Iterable[PurityRule], settings: dict[str, str]) -> dict[str, Any]:
    if snapshot is None:
        return {
            "configured": False,
            "message": "No rate configured yet",
            "settings": settings,
            "gold": [],
            "silver": None,
        }
    return {
        "configured": True,
        "snapshot_id": snapshot.id,
        "source": snapshot.source,
        "gold_24k_per_10g": money(snapshot.gold_24k_per_10g),
        "silver_per_kg": money(snapshot.silver_per_kg),
        "gold_premium_per_10g": money(snapshot.gold_premium_per_10g),
        "gold_margin_per_10g": money(snapshot.gold_margin_per_10g),
        "gold_buy_spread_per_10g": money(snapshot.gold_buy_spread_per_10g),
        "gold_sell_spread_per_10g": money(snapshot.gold_sell_spread_per_10g),
        "silver_premium_per_kg": money(snapshot.silver_premium_per_kg),
        "silver_margin_per_kg": money(snapshot.silver_margin_per_kg),
        "silver_buy_spread_per_kg": money(snapshot.silver_buy_spread_per_kg),
        "silver_sell_spread_per_kg": money(snapshot.silver_sell_spread_per_kg),
        "gst_enabled": snapshot.gst_enabled,
        "gst_percentage": money(snapshot.gst_percentage),
        "validity_minutes": snapshot.validity_minutes,
        "valid_until": snapshot.valid_until.isoformat(),
        "last_updated_at": snapshot.created_at.isoformat(),
        "last_updated_epoch": int(snapshot.created_at.replace(tzinfo=timezone.utc).timestamp()),
        "notes": snapshot.notes,
        "settings": settings,
        "gold": calculate_gold_rates(snapshot, purity_rules),
        "silver": calculate_silver_rates(snapshot),
    }


def snapshot_dict(snapshot: RateSnapshot | None) -> dict[str, Any] | None:
    if snapshot is None:
        return None
    return {
        "id": snapshot.id,
        "source": snapshot.source,
        "gold_24k_per_10g": money(snapshot.gold_24k_per_10g),
        "silver_per_kg": money(snapshot.silver_per_kg),
        "gold_premium_per_10g": money(snapshot.gold_premium_per_10g),
        "gold_margin_per_10g": money(snapshot.gold_margin_per_10g),
        "gold_buy_spread_per_10g": money(snapshot.gold_buy_spread_per_10g),
        "gold_sell_spread_per_10g": money(snapshot.gold_sell_spread_per_10g),
        "silver_premium_per_kg": money(snapshot.silver_premium_per_kg),
        "silver_margin_per_kg": money(snapshot.silver_margin_per_kg),
        "silver_buy_spread_per_kg": money(snapshot.silver_buy_spread_per_kg),
        "silver_sell_spread_per_kg": money(snapshot.silver_sell_spread_per_kg),
        "gst_enabled": snapshot.gst_enabled,
        "gst_percentage": money(snapshot.gst_percentage),
        "validity_minutes": snapshot.validity_minutes,
        "valid_until": snapshot.valid_until.isoformat(),
        "notes": snapshot.notes,
        "created_by": snapshot.created_by,
        "created_at": snapshot.created_at.isoformat(),
    }


def is_expired(valid_until: datetime) -> bool:
    now = datetime.now(timezone.utc)
    if valid_until.tzinfo is None:
        valid_until = valid_until.replace(tzinfo=timezone.utc)
    return valid_until <= now
