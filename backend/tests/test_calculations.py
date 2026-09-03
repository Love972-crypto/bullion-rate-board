from datetime import datetime, timezone

from app.models import PurityRule, RateSnapshot
from app.services.calculations import calculate_gold_rates, calculate_rate_lock_total, calculate_silver_rates


def test_gold_calculation_applies_purity_spreads_gst_and_ordering():
    snapshot = RateSnapshot(
        gold_24k_per_10g=100000,
        silver_per_kg=90000,
        gold_premium_per_10g=100,
        gold_margin_per_10g=50,
        gold_buy_spread_per_10g=20,
        gold_sell_spread_per_10g=30,
        gst_enabled=True,
        gst_percentage=3,
        validity_minutes=60,
        valid_until=datetime.now(timezone.utc),
    )
    rules = [
        PurityRule(name="18K", karat=18, factor=0.750, is_active=False, sort_order=0),
        PurityRule(name="22K", karat=22, factor=0.916, is_active=True, sort_order=2),
        PurityRule(name="24K", karat=24, factor=1.000, is_active=True, sort_order=1),
    ]

    rows = calculate_gold_rates(snapshot, rules)

    assert [row["name"] for row in rows] == ["24K", "22K"]
    row_22k = rows[1]
    assert row_22k["purity_rate_per_10g"] == 91600.00
    assert row_22k["market_rate_per_10g"] == 91700.00
    assert row_22k["buy_rate_per_10g"] == 91680.00
    assert row_22k["sell_rate_per_10g"] == 91780.00
    assert row_22k["gst_amount_per_10g"] == 2753.40
    assert row_22k["gst_inclusive_sell_rate_per_gram"] == 9453.34


def test_silver_calculation_can_disable_gst():
    snapshot = RateSnapshot(
        gold_24k_per_10g=100000,
        silver_per_kg=100000,
        silver_premium_per_kg=500,
        silver_margin_per_kg=100,
        silver_buy_spread_per_kg=200,
        silver_sell_spread_per_kg=25,
        gst_enabled=False,
        gst_percentage=18,
        validity_minutes=60,
        valid_until=datetime.now(timezone.utc),
    )

    silver = calculate_silver_rates(snapshot)

    assert silver["market_rate_per_kg"] == 100500.00
    assert silver["buy_rate_per_kg"] == 100300.00
    assert silver["sell_rate_per_kg"] == 100625.00
    assert silver["gst_amount_per_kg"] == 0
    assert silver["gst_inclusive_sell_rate_per_kg"] == silver["sell_rate_per_kg"]


def test_rate_lock_total_rounds_money_half_up():
    assert calculate_rate_lock_total(1234.567, 2.5) == 3086.42
    assert calculate_rate_lock_total(10.011, 5) == 50.06
