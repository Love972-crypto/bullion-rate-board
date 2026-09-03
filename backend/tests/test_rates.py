from datetime import datetime, timedelta, timezone

from app.models import RateSnapshot


def rate_payload(**overrides):
    payload = {
        "gold_24k_per_10g": 80000,
        "silver_per_kg": 95000,
        "gold_premium_per_10g": 100,
        "gold_margin_per_10g": 200,
        "gold_buy_spread_per_10g": 50,
        "gold_sell_spread_per_10g": 75,
        "silver_premium_per_kg": 300,
        "silver_margin_per_kg": 400,
        "silver_buy_spread_per_kg": 125,
        "silver_sell_spread_per_kg": 175,
        "gst_enabled": True,
        "gst_percentage": 3,
        "validity_minutes": 45,
        "notes": "opening board",
        "source": "Manual",
    }
    payload.update(overrides)
    return payload


def test_rate_update_sets_current_and_history(client, admin_headers):
    created = client.post("/api/rates/update", json=rate_payload(), headers=admin_headers)

    assert created.status_code == 200
    body = created.json()
    assert body["configured"] is True
    assert body["gold_24k_per_10g"] == 80000.00
    assert body["silver"]["sell_rate_per_kg"] == 95875.00
    assert body["notes"] == "opening board"

    current = client.get("/api/rates/current", headers=admin_headers)
    assert current.status_code == 200
    assert current.json()["snapshot_id"] == body["snapshot_id"]

    second = client.post(
        "/api/rates/update",
        json=rate_payload(source="Mock API", gold_24k_per_10g=81000, notes="auto update"),
        headers=admin_headers,
    )
    assert second.status_code == 200

    history = client.get("/api/rates/history", headers=admin_headers)
    assert history.status_code == 200
    assert history.json()["total"] == 2
    assert history.json()["items"][0]["notes"] == "auto update"

    filtered = client.get("/api/rates/history?source=Mock%20API", headers=admin_headers)
    assert filtered.status_code == 200
    assert filtered.json()["total"] == 1
    assert filtered.json()["items"][0]["source"] == "Mock API"

    invalid_filter = client.get("/api/rates/history?source=Spot", headers=admin_headers)
    assert invalid_filter.status_code == 422


def test_current_rate_payload_uses_active_purity_rules_and_gst_toggle(client, admin_headers):
    active_rule = client.post(
        "/api/purity-rules",
        json={"name": "20K", "karat": 20, "factor": 0.833, "is_active": True, "sort_order": 0},
        headers=admin_headers,
    )
    assert active_rule.status_code == 200
    inactive_rule = client.post(
        "/api/purity-rules",
        json={"name": "10K", "karat": 10, "factor": 0.417, "is_active": False, "sort_order": 0},
        headers=admin_headers,
    )
    assert inactive_rule.status_code == 200

    response = client.post(
        "/api/rates/update",
        json=rate_payload(gst_enabled=False, gst_percentage=18),
        headers=admin_headers,
    )

    assert response.status_code == 200
    body = response.json()
    names = [row["name"] for row in body["gold"]]
    assert "20K" in names
    assert "10K" not in names

    row_20k = next(row for row in body["gold"] if row["name"] == "20K")
    assert row_20k["gst_amount_per_10g"] == 0
    assert row_20k["gst_inclusive_sell_rate_per_10g"] == row_20k["sell_rate_per_10g"]
    assert body["silver"]["gst_amount_per_kg"] == 0
    assert body["silver"]["gst_inclusive_sell_rate_per_kg"] == body["silver"]["sell_rate_per_kg"]


def test_public_display_candles_aggregate_recent_snapshots(client, session_factory):
    base_time = datetime(2026, 6, 24, 10, 0, tzinfo=timezone.utc)
    rows = [
        (base_time + timedelta(seconds=1), 100, 1000),
        (base_time + timedelta(seconds=20), 110, 980),
        (base_time + timedelta(seconds=50), 90, 990),
        (base_time + timedelta(seconds=61), 95, 1010),
    ]
    db = session_factory()
    try:
        for created_at, gold, silver in rows:
            db.add(
                RateSnapshot(
                    source="Fyers",
                    gold_24k_per_10g=gold,
                    silver_per_kg=silver,
                    gst_enabled=True,
                    gst_percentage=3,
                    validity_minutes=60,
                    valid_until=created_at + timedelta(minutes=60),
                    created_at=created_at,
                )
            )
        db.commit()
    finally:
        db.close()

    response = client.get("/api/display/candles?metal=gold&interval_seconds=60&limit=5")

    assert response.status_code == 200
    body = response.json()
    assert body["metal"] == "gold"
    assert body["unit"] == "per_10g"
    assert len(body["candles"]) == 2
    assert body["candles"][0]["open"] == 100
    assert body["candles"][0]["high"] == 110
    assert body["candles"][0]["low"] == 90
    assert body["candles"][0]["close"] == 90
    assert body["candles"][0]["count"] == 3
    assert body["candles"][1]["open"] == 95
