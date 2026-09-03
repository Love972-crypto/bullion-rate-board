from app.config import get_settings
from app.models import AuditLog, RateSnapshot
from app.services import fyers_feed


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
        "notes": "manual baseline",
        "source": "Manual",
    }
    payload.update(overrides)
    return payload


def fake_feed(settings):
    return {
        "raw": {"s": "ok"},
        "quotes": [
            {"symbol": settings["fyers_gold_symbol"], "ltp": 81234.5, "raw": {"n": settings["fyers_gold_symbol"]}},
            {"symbol": settings["fyers_silver_symbol"], "ltp": 97123.0, "raw": {"n": settings["fyers_silver_symbol"]}},
        ],
    }


def configure_fyers(client, admin_headers):
    response = client.put(
        "/api/settings",
        json={
            "settings": {
                "fyers_feed_enabled": "true",
                "fyers_auto_apply": "false",
                "fyers_refresh_interval_seconds": "60",
                "fyers_gold_symbol": "MCX:GOLDTESTFUT",
                "fyers_silver_symbol": "MCX:SILVERTESTFUT",
                "fyers_gold_ltp_to_10g_multiplier": "1",
                "fyers_silver_ltp_to_kg_multiplier": "1",
            }
        },
        headers=admin_headers,
    )
    assert response.status_code == 200


def test_fyers_auth_url_uses_env_credentials(client, admin_headers, monkeypatch):
    monkeypatch.setenv("FYERS_CLIENT_ID", "APPID-100")
    monkeypatch.setenv("FYERS_SECRET_KEY", "secret")
    monkeypatch.setenv("FYERS_REDIRECT_URI", "http://127.0.0.1:8000/api/integrations/fyers/callback")
    get_settings.cache_clear()
    try:
        response = client.get("/api/integrations/fyers/auth-url?state=test_state", headers=admin_headers)
    finally:
        get_settings.cache_clear()

    assert response.status_code == 200
    auth_url = response.json()["auth_url"]
    assert "https://api-t1.fyers.in/api/v3/generate-authcode" in auth_url
    assert "client_id=APPID-100" in auth_url
    assert "state=test_state" in auth_url


def test_fyers_preview_and_apply_use_mocked_quotes(client, admin_headers, session_factory, monkeypatch):
    client.post("/api/rates/update", json=rate_payload(), headers=admin_headers)
    configure_fyers(client, admin_headers)
    monkeypatch.setattr(fyers_feed, "fetch_fyers_quotes", fake_feed)

    preview = client.post("/api/integrations/fyers/preview", headers=admin_headers)
    assert preview.status_code == 200
    preview_body = preview.json()
    assert preview_body["suggested_snapshot"]["source"] == "Fyers"
    assert preview_body["suggested_snapshot"]["gold_24k_per_10g"] == 81234.5
    assert preview_body["calculated"]["silver_per_kg"] == 97123.0

    applied = client.post("/api/integrations/fyers/apply", headers=admin_headers)
    assert applied.status_code == 200
    body = applied.json()
    assert body["source"] == "Fyers"
    assert body["gold_24k_per_10g"] == 81234.5
    assert body["gold_margin_per_10g"] == 200
    assert body["silver_per_kg"] == 97123.0

    db = session_factory()
    try:
        latest = db.query(RateSnapshot).order_by(RateSnapshot.id.desc()).first()
        assert latest.source == "Fyers"
        assert db.query(AuditLog).filter(AuditLog.action == "fyers_feed_apply").count() == 1
    finally:
        db.close()


def test_fyers_status_never_exposes_access_token(client, admin_headers, monkeypatch, tmp_path):
    monkeypatch.setattr(fyers_feed, "TOKEN_FILE", tmp_path / ".fyers_access_token")
    fyers_feed.save_access_token("secret-token")

    response = client.get("/api/integrations/fyers/status", headers=admin_headers)

    assert response.status_code == 200
    body = response.json()
    assert body["authenticated"] is True
    assert "secret-token" not in response.text
