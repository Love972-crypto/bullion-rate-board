from datetime import datetime, timedelta, timezone

from app.models import AuditLog, RateLock, User
from app.services.calculations import calculate_rate_lock_total


def rate_lock_payload(**overrides):
    payload = {
        "customer_name": "Current Customer",
        "customer_mobile": "5551111",
        "metal": "gold",
        "purity": "22K",
        "locked_rate_per_gram": 7100,
        "quantity_grams": 3.25,
        "validity_minutes": 30,
    }
    payload.update(overrides)
    return payload


def test_list_rate_locks_expires_stale_active_locks(client, admin_headers, session_factory):
    db = session_factory()
    try:
        admin = db.query(User).filter(User.username == "admin").one()
        expired_lock = RateLock(
            customer_name="Past Customer",
            customer_mobile="5550000",
            metal="silver",
            locked_rate_per_gram=100,
            quantity_grams=2,
            total_estimated_value=calculate_rate_lock_total(100, 2),
            valid_until=datetime.now(timezone.utc) - timedelta(minutes=1),
            status="active",
            created_by=admin.id,
        )
        db.add(expired_lock)
        db.commit()
        expired_lock_id = expired_lock.id
    finally:
        db.close()

    created = client.post(
        "/api/rate-locks",
        json={
            "customer_name": "Current Customer",
            "customer_mobile": "5551111",
            "metal": "gold",
            "purity": "22K",
            "locked_rate_per_gram": 7100,
            "quantity_grams": 3.25,
            "validity_minutes": 30,
        },
        headers=admin_headers,
    )
    assert created.status_code == 200
    assert created.json()["total_estimated_value"] == 23075.00

    listed = client.get("/api/rate-locks", headers=admin_headers)
    assert listed.status_code == 200
    statuses = {item["id"]: item["status"] for item in listed.json()}

    assert statuses[expired_lock_id] == "expired"
    assert statuses[created.json()["id"]] == "active"

    db = session_factory()
    try:
        assert db.get(RateLock, expired_lock_id).status == "expired"
        audit = db.query(AuditLog).filter(AuditLog.action == "booking_expired").one()
        assert audit.entity_id == str(expired_lock_id)
        assert audit.old_value["status"] == "active"
        assert audit.new_value["status"] == "expired"
    finally:
        db.close()


def test_cancelled_rate_lock_cannot_be_completed(client, admin_headers, session_factory):
    created = client.post("/api/rate-locks", json=rate_lock_payload(), headers=admin_headers)
    assert created.status_code == 200
    lock_id = created.json()["id"]

    cancelled = client.put(f"/api/rate-locks/{lock_id}/cancel", headers=admin_headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    completed = client.put(f"/api/rate-locks/{lock_id}/complete", headers=admin_headers)
    assert completed.status_code == 409

    db = session_factory()
    try:
        assert db.get(RateLock, lock_id).status == "cancelled"
        assert db.query(AuditLog).filter(AuditLog.action == "booking_cancelled").count() == 1
        assert db.query(AuditLog).filter(AuditLog.action == "booking_completed").count() == 0
    finally:
        db.close()


def test_active_rate_lock_can_be_completed_once(client, admin_headers, session_factory):
    created = client.post("/api/rate-locks", json=rate_lock_payload(), headers=admin_headers)
    assert created.status_code == 200
    lock_id = created.json()["id"]

    completed = client.put(f"/api/rate-locks/{lock_id}/complete", headers=admin_headers)
    assert completed.status_code == 200
    assert completed.json()["status"] == "completed"

    repeated = client.put(f"/api/rate-locks/{lock_id}/complete", headers=admin_headers)
    assert repeated.status_code == 409

    db = session_factory()
    try:
        assert db.get(RateLock, lock_id).status == "completed"
        assert db.query(AuditLog).filter(AuditLog.action == "booking_completed").count() == 1
    finally:
        db.close()


def test_expired_rate_lock_cannot_be_completed(client, admin_headers, session_factory):
    created = client.post("/api/rate-locks", json=rate_lock_payload(), headers=admin_headers)
    assert created.status_code == 200
    lock_id = created.json()["id"]

    db = session_factory()
    try:
        lock = db.get(RateLock, lock_id)
        lock.valid_until = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
    finally:
        db.close()

    completed = client.put(f"/api/rate-locks/{lock_id}/complete", headers=admin_headers)
    assert completed.status_code == 409

    db = session_factory()
    try:
        assert db.get(RateLock, lock_id).status == "expired"
        assert db.query(AuditLog).filter(AuditLog.action == "booking_expired").count() == 1
        assert db.query(AuditLog).filter(AuditLog.action == "booking_completed").count() == 0
    finally:
        db.close()
