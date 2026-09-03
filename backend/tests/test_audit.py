import csv
import io

from app.models import AuditLog


def test_audit_logs_return_page_and_filter_by_action(client, admin_headers):
    client.post("/api/rates/update", json=rate_payload(), headers=admin_headers)
    client.post("/api/rates/update", json=rate_payload(notes="second"), headers=admin_headers)

    page = client.get("/api/audit-logs?limit=1&offset=0&action=rate_update", headers=admin_headers)

    assert page.status_code == 200
    body = page.json()
    assert body["total"] == 2
    assert body["limit"] == 1
    assert body["offset"] == 0
    assert len(body["items"]) == 1
    assert body["items"][0]["action"] == "rate_update"


def test_history_export_returns_csv_and_audits(client, admin_headers, session_factory):
    client.post("/api/rates/update", json=rate_payload(notes="=SUM(1,1)"), headers=admin_headers)
    client.post("/api/rates/update", json=rate_payload(source="Mock API", notes="mock movement"), headers=admin_headers)

    response = client.get("/api/rates/history/export?source=Manual", headers=admin_headers)

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    assert "gold_24k_per_10g" in response.text
    rows = list(csv.DictReader(io.StringIO(response.text)))
    assert len(rows) == 1
    assert rows[0]["source"] == "Manual"
    assert rows[0]["notes"] == "'=SUM(1,1)"

    db = session_factory()
    try:
        audit = db.query(AuditLog).filter(AuditLog.action == "export_history").one()
        assert audit.new_value == {"rows": 1, "source": "Manual"}
    finally:
        db.close()


def test_history_export_requires_admin_without_audit(client, session_factory):
    response = client.get("/api/rates/history/export")

    assert response.status_code == 401

    db = session_factory()
    try:
        assert db.query(AuditLog).filter(AuditLog.action == "export_history").count() == 0
    finally:
        db.close()


def test_settings_reject_unknown_keys_without_audit(client, admin_headers, session_factory):
    response = client.put("/api/settings", json={"settings": {"unsafe": "value"}}, headers=admin_headers)

    assert response.status_code == 422

    db = session_factory()
    try:
        assert db.query(AuditLog).filter(AuditLog.action == "settings_update").count() == 0
    finally:
        db.close()


def test_purity_duplicate_rejected(client, admin_headers):
    created = client.post(
        "/api/purity-rules",
        json={"name": "20K", "karat": 20, "factor": 0.833, "is_active": True, "sort_order": 5},
        headers=admin_headers,
    )
    assert created.status_code == 200

    duplicate = client.post(
        "/api/purity-rules",
        json={"name": "20k", "karat": 20, "factor": 0.833, "is_active": True, "sort_order": 6},
        headers=admin_headers,
    )
    assert duplicate.status_code == 409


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
        "notes": "audit board",
        "source": "Manual",
    }
    payload.update(overrides)
    return payload
