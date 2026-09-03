from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import HTMLResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import RateSnapshot, User
from app.routers.rates import active_purity_rules, current_rate_payload
from app.services import fyers_feed
from app.services.audit import add_audit_log, client_ip
from app.services.calculations import calculate_rate_response, snapshot_dict
from app.services.settings import get_settings_dict
from app.services.websocket import manager

router = APIRouter(prefix="/api/integrations/fyers", tags=["integrations"])


def fyers_http_error(error: Exception) -> HTTPException:
    if isinstance(error, fyers_feed.FyersConfigurationError):
        return HTTPException(status_code=400, detail=str(error))
    if isinstance(error, fyers_feed.FyersAuthenticationError):
        return HTTPException(status_code=401, detail=str(error))
    if isinstance(error, fyers_feed.FyersFeedError):
        return HTTPException(status_code=502, detail=str(error))
    return HTTPException(status_code=500, detail="Fyers integration failed")


@router.get("/status")
def fyers_status(db: Session = Depends(get_db), current_user: User = Depends(require_admin)) -> dict:
    return fyers_feed.get_fyers_status(get_settings_dict(db))


@router.get("/auth-url")
def fyers_auth_url(
    state: str = Query(default="bullion_rate_board", max_length=120),
    current_user: User = Depends(require_admin),
) -> dict:
    try:
        return {"auth_url": fyers_feed.generate_auth_url(state=state)}
    except Exception as exc:
        raise fyers_http_error(exc) from exc


@router.get("/callback", response_class=HTMLResponse)
def fyers_callback(
    auth_code: str | None = None,
    code: str | None = None,
    state: str | None = None,
    s: str | None = None,
    message: str | None = None,
) -> HTMLResponse:
    returned_code = auth_code or code
    if s == "error" or not returned_code:
        body = fyers_feed.callback_html("Fyers Login Failed", message or "Fyers did not return an auth code.", ok=False)
        return HTMLResponse(body, status_code=400)
    try:
        fyers_feed.exchange_auth_code(returned_code)
    except Exception as exc:
        body = fyers_feed.callback_html("Fyers Token Save Failed", str(exc), ok=False)
        return HTMLResponse(body, status_code=400)
    body = fyers_feed.callback_html("Fyers Connected", "The Fyers access token was saved locally for this backend.", ok=True)
    return HTMLResponse(body)


@router.post("/preview")
def fyers_preview(db: Session = Depends(get_db), current_user: User = Depends(require_admin)) -> dict:
    try:
        built = fyers_feed.build_rate_fields_from_fyers(db, get_settings_dict(db))
    except Exception as exc:
        raise fyers_http_error(exc) from exc
    snapshot = RateSnapshot(**built["fields"], created_by=current_user.id)
    calculated = calculate_rate_response(snapshot, active_purity_rules(db), get_settings_dict(db))
    return {
        "status": "ok",
        "feed": built["feed"],
        "suggested_snapshot": snapshot_dict(snapshot),
        "calculated": calculated,
    }


@router.post("/apply")
async def fyers_apply(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> dict:
    try:
        snapshot, latest, feed = fyers_feed.apply_fyers_snapshot(db, get_settings_dict(db), current_user.id)
    except Exception as exc:
        raise fyers_http_error(exc) from exc
    add_audit_log(
        db,
        action="rate_update",
        entity_type="rate_snapshot",
        entity_id=snapshot.id,
        old_value=snapshot_dict(latest),
        new_value=snapshot_dict(snapshot),
        user_id=current_user.id,
        ip_address=client_ip(request),
    )
    add_audit_log(
        db,
        action="fyers_feed_apply",
        entity_type="rate_snapshot",
        entity_id=snapshot.id,
        new_value={"symbols": [row["symbol"] for row in feed["quotes"]]},
        user_id=current_user.id,
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(snapshot)
    response = current_rate_payload(db)
    await manager.broadcast(response)
    return response


@router.delete("/token", status_code=204)
def fyers_clear_token(current_user: User = Depends(require_admin)) -> None:
    fyers_feed.clear_access_token()
