import asyncio
import hashlib
import html
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx
from sqlalchemy.orm import Session

from app.config import BASE_DIR, get_settings
from app.database import SessionLocal
from app.models import RateSnapshot
from app.services.audit import add_audit_log
from app.services.calculations import snapshot_dict
from app.services.settings import get_settings_dict
from app.services.websocket import manager


FYERS_AUTH_PATH = "/api/v3/generate-authcode"
FYERS_VALIDATE_AUTHCODE_PATH = "/api/v3/validate-authcode"
FYERS_QUOTES_PATH = "/data/quotes"
DEFAULT_FYERS_REFRESH_INTERVAL_SECONDS = 60
MIN_FYERS_REFRESH_INTERVAL_SECONDS = 1
MAX_VALIDITY_MINUTES = 10080
TOKEN_FILE = BASE_DIR / ".fyers_access_token"


class FyersError(RuntimeError):
    pass


class FyersConfigurationError(FyersError):
    pass


class FyersAuthenticationError(FyersError):
    pass


class FyersFeedError(FyersError):
    pass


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


def float_setting(settings: dict[str, str], key: str, default: float) -> float:
    try:
        value = float(str(settings.get(key, default)).strip())
    except (TypeError, ValueError):
        value = default
    return value if value > 0 else default


def latest_snapshot(db: Session) -> RateSnapshot | None:
    return db.query(RateSnapshot).order_by(RateSnapshot.created_at.desc(), RateSnapshot.id.desc()).first()


def fyers_configured() -> bool:
    settings = get_settings()
    return bool(settings.fyers_client_id.strip() and settings.fyers_secret_key.strip() and settings.fyers_redirect_uri.strip())


def read_access_token() -> str:
    settings = get_settings()
    if settings.fyers_access_token.strip():
        return settings.fyers_access_token.strip()
    if TOKEN_FILE.exists():
        return TOKEN_FILE.read_text(encoding="utf-8").strip()
    return ""


def save_access_token(token: str) -> None:
    TOKEN_FILE.write_text(token.strip(), encoding="utf-8")


def clear_access_token() -> None:
    if TOKEN_FILE.exists():
        TOKEN_FILE.unlink()


def auth_header() -> str:
    settings = get_settings()
    token = read_access_token()
    if not settings.fyers_client_id.strip():
        raise FyersConfigurationError("FYERS_CLIENT_ID is not configured")
    if not token:
        raise FyersAuthenticationError("Fyers access token is not available. Complete the Fyers login flow first.")
    return f"{settings.fyers_client_id.strip()}:{token}"


def generate_auth_url(state: str = "bullion_rate_board") -> str:
    settings = get_settings()
    if not fyers_configured():
        raise FyersConfigurationError("Set FYERS_CLIENT_ID, FYERS_SECRET_KEY, and FYERS_REDIRECT_URI in backend/.env")
    params = {
        "client_id": settings.fyers_client_id.strip(),
        "redirect_uri": settings.fyers_redirect_uri.strip(),
        "response_type": "code",
        "state": state,
    }
    return f"{settings.fyers_api_base.rstrip('/')}{FYERS_AUTH_PATH}?{urlencode(params)}"


def exchange_auth_code(auth_code: str) -> dict:
    settings = get_settings()
    if not fyers_configured():
        raise FyersConfigurationError("Fyers app credentials are not configured")
    app_id_hash = hashlib.sha256(f"{settings.fyers_client_id.strip()}:{settings.fyers_secret_key.strip()}".encode()).hexdigest()
    payload = {"grant_type": "authorization_code", "appIdHash": app_id_hash, "code": auth_code}
    with httpx.Client(timeout=settings.fyers_request_timeout_seconds) as client:
        response = client.post(f"{settings.fyers_api_base.rstrip('/')}{FYERS_VALIDATE_AUTHCODE_PATH}", json=payload)
    data = response.json() if response.headers.get("content-type", "").lower().startswith("application/json") else {}
    if response.status_code >= 400 or data.get("s") == "error":
        raise FyersAuthenticationError(str(data.get("message") or data.get("detail") or response.text or "Fyers auth failed"))
    token = str(data.get("access_token") or data.get("data", {}).get("access_token") or "").strip()
    if not token:
        raise FyersAuthenticationError("Fyers did not return an access token")
    save_access_token(token)
    return {"status": "ok", "token_saved": True, "raw": sanitize_auth_response(data)}


def sanitize_auth_response(data: dict) -> dict:
    clean = dict(data)
    if "access_token" in clean:
        clean["access_token"] = "***saved locally***"
    if isinstance(clean.get("data"), dict) and "access_token" in clean["data"]:
        clean["data"] = {**clean["data"], "access_token": "***saved locally***"}
    return clean


def fetch_fyers_quotes(settings_dict: dict[str, str]) -> dict:
    settings = get_settings()
    symbols = [
        settings_dict.get("fyers_gold_symbol", "").strip(),
        settings_dict.get("fyers_silver_symbol", "").strip(),
    ]
    symbols = [symbol for symbol in symbols if symbol]
    if not symbols:
        raise FyersConfigurationError("Configure at least one Fyers symbol in Settings")
    with httpx.Client(timeout=settings.fyers_request_timeout_seconds) as client:
        response = client.get(
            f"{settings.fyers_api_base.rstrip('/')}{FYERS_QUOTES_PATH}",
            params={"symbols": ",".join(symbols)},
            headers={"Authorization": auth_header(), "Accept": "application/json"},
        )
    try:
        data = response.json()
    except ValueError as exc:
        raise FyersFeedError("Fyers quotes response was not JSON") from exc
    if response.status_code >= 400 or data.get("s") == "error":
        raise FyersFeedError(str(data.get("message") or data.get("detail") or response.text or "Fyers quotes failed"))
    quotes = parse_quote_payload(data)
    if not quotes:
        raise FyersFeedError("Fyers quotes response did not include any quote rows")
    return {"raw": data, "quotes": quotes}


def parse_quote_payload(data: dict) -> list[dict]:
    rows = data.get("d") or data.get("data") or []
    if isinstance(rows, dict):
        rows = [rows]
    quotes: list[dict] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        values = row.get("v") if isinstance(row.get("v"), dict) else row
        symbol = str(row.get("n") or row.get("symbol") or values.get("symbol") or "").strip()
        ltp = values.get("lp", values.get("ltp", values.get("last_price")))
        try:
            ltp_value = float(ltp)
        except (TypeError, ValueError):
            continue
        if symbol and ltp_value > 0:
            quotes.append({"symbol": symbol, "ltp": ltp_value, "raw": row})
    return quotes


def quote_for_symbol(quotes: list[dict], symbol: str) -> dict | None:
    normalized = symbol.strip().upper()
    for quote in quotes:
        if quote["symbol"].strip().upper() == normalized:
            return quote
    return None


def build_rate_fields_from_fyers(db: Session, settings_dict: dict[str, str]) -> dict:
    latest = latest_snapshot(db)
    feed = fetch_fyers_quotes(settings_dict)
    quotes = feed["quotes"]
    gold_symbol = settings_dict.get("fyers_gold_symbol", "").strip()
    silver_symbol = settings_dict.get("fyers_silver_symbol", "").strip()
    gold_quote = quote_for_symbol(quotes, gold_symbol) if gold_symbol else None
    silver_quote = quote_for_symbol(quotes, silver_symbol) if silver_symbol else None

    if latest is None and (gold_quote is None or silver_quote is None):
        raise FyersConfigurationError("Configure both gold and silver Fyers symbols before first Fyers apply")

    validity_minutes = int_setting(
        settings_dict,
        "default_validity_minutes",
        int(latest.validity_minutes) if latest else 60,
        minimum=1,
        maximum=MAX_VALIDITY_MINUTES,
    )
    gst_percentage = float(latest.gst_percentage) if latest else float_setting(settings_dict, "gst_percentage", 3)
    fields = {
        "source": "Fyers",
        "gold_24k_per_10g": float(latest.gold_24k_per_10g) if latest else 1,
        "silver_per_kg": float(latest.silver_per_kg) if latest else 1,
        "gold_premium_per_10g": float(latest.gold_premium_per_10g) if latest else 0,
        "gold_margin_per_10g": float(latest.gold_margin_per_10g) if latest else 0,
        "gold_buy_spread_per_10g": float(latest.gold_buy_spread_per_10g) if latest else 0,
        "gold_sell_spread_per_10g": float(latest.gold_sell_spread_per_10g) if latest else 0,
        "silver_premium_per_kg": float(latest.silver_premium_per_kg) if latest else 0,
        "silver_margin_per_kg": float(latest.silver_margin_per_kg) if latest else 0,
        "silver_buy_spread_per_kg": float(latest.silver_buy_spread_per_kg) if latest else 0,
        "silver_sell_spread_per_kg": float(latest.silver_sell_spread_per_kg) if latest else 0,
        "gst_enabled": bool(latest.gst_enabled) if latest else True,
        "gst_percentage": gst_percentage,
        "validity_minutes": validity_minutes,
        "valid_until": datetime.now(timezone.utc) + timedelta(minutes=validity_minutes),
        "created_at": datetime.now(timezone.utc),
        "notes": "Fyers feed applied",
    }
    if gold_quote is not None:
        fields["gold_24k_per_10g"] = gold_quote["ltp"] * float_setting(settings_dict, "fyers_gold_ltp_to_10g_multiplier", 1)
        fields["notes"] += f"; gold {gold_symbol} LTP {gold_quote['ltp']}"
    if silver_quote is not None:
        fields["silver_per_kg"] = silver_quote["ltp"] * float_setting(settings_dict, "fyers_silver_ltp_to_kg_multiplier", 1)
        fields["notes"] += f"; silver {silver_symbol} LTP {silver_quote['ltp']}"
    return {"fields": fields, "feed": feed, "latest": latest}


def get_fyers_status(settings_dict: dict[str, str]) -> dict:
    return {
        "enabled": truthy(settings_dict.get("fyers_feed_enabled")),
        "auto_apply": truthy(settings_dict.get("fyers_auto_apply")),
        "configured": fyers_configured(),
        "authenticated": bool(read_access_token()),
        "client_id_present": bool(get_settings().fyers_client_id.strip()),
        "redirect_uri": get_settings().fyers_redirect_uri,
        "gold_symbol": settings_dict.get("fyers_gold_symbol", ""),
        "silver_symbol": settings_dict.get("fyers_silver_symbol", ""),
        "refresh_interval_seconds": int_setting(
            settings_dict,
            "fyers_refresh_interval_seconds",
            DEFAULT_FYERS_REFRESH_INTERVAL_SECONDS,
            minimum=MIN_FYERS_REFRESH_INTERVAL_SECONDS,
        ),
    }


def should_auto_apply_fyers(settings_dict: dict[str, str]) -> bool:
    return truthy(settings_dict.get("fyers_feed_enabled")) and truthy(settings_dict.get("fyers_auto_apply"))


def apply_fyers_snapshot(db: Session, settings_dict: dict[str, str], user_id: int | None = None) -> tuple[RateSnapshot, RateSnapshot | None, dict]:
    built = build_rate_fields_from_fyers(db, settings_dict)
    latest = built["latest"]
    snapshot = RateSnapshot(**built["fields"], created_by=user_id)
    db.add(snapshot)
    db.flush()
    return snapshot, latest, built["feed"]


def callback_html(title: str, message: str, *, ok: bool) -> str:
    color = "#0f766e" if ok else "#b91c1c"
    return f"""
    <!doctype html>
    <html>
      <head><title>{html.escape(title)}</title></head>
      <body style="font-family:Segoe UI,Arial,sans-serif;max-width:720px;margin:48px auto;line-height:1.5;color:#0f172a">
        <h1 style="color:{color};font-size:28px">{html.escape(title)}</h1>
        <p>{html.escape(message)}</p>
        <p>You can close this tab and return to the Bullion Rate Board admin Settings page.</p>
      </body>
    </html>
    """


def _fyers_loop_once() -> dict | None:
    with SessionLocal() as db:
        settings_dict = get_settings_dict(db)
        if not should_auto_apply_fyers(settings_dict):
            return None
        snapshot, latest, _feed = apply_fyers_snapshot(db, settings_dict)
        add_audit_log(
            db,
            action="rate_update",
            entity_type="rate_snapshot",
            entity_id=snapshot.id,
            old_value=snapshot_dict(latest),
            new_value=snapshot_dict(snapshot),
        )
        db.commit()
        from app.routers.rates import current_rate_payload

        return current_rate_payload(db)


async def fyers_feed_loop() -> None:
    while True:
        started = asyncio.get_running_loop().time()
        interval = DEFAULT_FYERS_REFRESH_INTERVAL_SECONDS
        payload_to_broadcast: dict | None = None
        try:
            with SessionLocal() as db:
                settings_dict = get_settings_dict(db)
                interval = int_setting(
                    settings_dict,
                    "fyers_refresh_interval_seconds",
                    DEFAULT_FYERS_REFRESH_INTERVAL_SECONDS,
                    minimum=MIN_FYERS_REFRESH_INTERVAL_SECONDS,
                )
            payload_to_broadcast = await asyncio.to_thread(_fyers_loop_once)
        except Exception:
            pass
        if payload_to_broadcast is not None:
            await manager.broadcast(payload_to_broadcast)
        elapsed = asyncio.get_running_loop().time() - started
        await asyncio.sleep(max(0.0, interval - elapsed))
