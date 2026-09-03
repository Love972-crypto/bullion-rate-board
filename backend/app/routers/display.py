from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import SessionLocal, get_db
from app.models import RateSnapshot
from app.routers.rates import current_rate_payload
from app.services.websocket import manager

router = APIRouter(tags=["display"])


def candle_timestamp(value: datetime) -> int:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return int(value.timestamp())


def snapshot_price(snapshot: RateSnapshot, metal: Literal["gold", "silver"]) -> float:
    if metal == "gold":
        return float(snapshot.gold_24k_per_10g)
    return float(snapshot.silver_per_kg)


def build_candles(snapshots: list[RateSnapshot], metal: Literal["gold", "silver"], interval_seconds: int, limit: int) -> list[dict]:
    buckets: dict[int, dict] = {}
    order: list[int] = []
    for snapshot in snapshots:
        timestamp = candle_timestamp(snapshot.created_at)
        bucket = timestamp - (timestamp % interval_seconds)
        price = snapshot_price(snapshot, metal)
        if bucket not in buckets:
            buckets[bucket] = {
                "time": datetime.fromtimestamp(bucket, tz=timezone.utc).isoformat(),
                "epoch": bucket,
                "open": price,
                "high": price,
                "low": price,
                "close": price,
                "count": 1,
            }
            order.append(bucket)
            continue
        candle = buckets[bucket]
        candle["high"] = max(candle["high"], price)
        candle["low"] = min(candle["low"], price)
        candle["close"] = price
        candle["count"] += 1
    return [buckets[key] for key in order[-limit:]]


@router.get("/api/display/current")
def display_current(db: Session = Depends(get_db)) -> dict:
    return current_rate_payload(db)


@router.get("/api/display/candles")
def display_candles(
    metal: Literal["gold", "silver"] = "gold",
    interval_seconds: int = Query(default=5, ge=1, le=3600),
    limit: int = Query(default=72, ge=1, le=240),
    snapshot_limit: int = Query(default=1200, ge=1, le=5000),
    db: Session = Depends(get_db),
) -> dict:
    rows = (
        db.query(RateSnapshot)
        .order_by(RateSnapshot.created_at.desc(), RateSnapshot.id.desc())
        .limit(snapshot_limit)
        .all()
    )
    snapshots = list(reversed(rows))
    unit = "per_10g" if metal == "gold" else "per_kg"
    return {
        "metal": metal,
        "unit": unit,
        "interval_seconds": interval_seconds,
        "candles": build_candles(snapshots, metal, interval_seconds, limit),
    }


@router.websocket("/ws/rates")
async def websocket_rates(websocket: WebSocket) -> None:
    origin = websocket.headers.get("origin")
    allowed = set(get_settings().cors_origin_list)
    if origin and origin not in allowed:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return
    await manager.connect(websocket)
    try:
        with SessionLocal() as db:
            payload = current_rate_payload(db)
        sent = await manager.send_rate(websocket, payload, event="snapshot")
        if not sent:
            return
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        manager.disconnect(websocket)
