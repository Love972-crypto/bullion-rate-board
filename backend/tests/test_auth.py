from app.models import AuditLog, User
from app.security import hash_password


def test_login_returns_token_and_me_uses_current_user(client):
    response = client.post("/api/auth/login", json={"username": "admin", "password": "admin123"})

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["must_change_password"] is True
    assert body["user"]["username"] == "admin"

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"})

    assert me.status_code == 200
    assert me.json()["username"] == "admin"


def test_bad_login_is_rejected_and_audited(client, session_factory):
    response = client.post("/api/auth/login", json={"username": "admin", "password": "wrong-password"})

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid username or password"

    db = session_factory()
    try:
        audit = db.query(AuditLog).filter(AuditLog.action == "failed_login").one()
        assert audit.entity_type == "user"
        assert audit.entity_id == "admin"
        assert audit.new_value == {"username": "admin"}
    finally:
        db.close()


def test_admin_routes_require_authenticated_admin(client, session_factory):
    unauthenticated = client.get("/api/rates/current")
    assert unauthenticated.status_code == 401

    db = session_factory()
    try:
        db.add(
            User(
                username="viewer",
                password_hash=hash_password("viewer-pass"),
                full_name="Viewer",
                role="viewer",
                must_change_password=False,
            )
        )
        db.commit()
    finally:
        db.close()

    login = client.post("/api/auth/login", json={"username": "viewer", "password": "viewer-pass"})
    assert login.status_code == 200

    forbidden = client.get(
        "/api/rates/current",
        headers={"Authorization": f"Bearer {login.json()['access_token']}"},
    )
    assert forbidden.status_code == 403
    assert forbidden.json()["detail"] == "Admin access required"
