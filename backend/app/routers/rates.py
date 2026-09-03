import csv
import io
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import PurityRule, RateSnapshot, User
from app.schemas import RateSource, RateUpdateRequest
from app.services.audit import add_audit_log, client_ip
from app.services.calculations import calculate_rate_response, snapshot_dict
from app.services.settings import get_settings_dict
from app.services.websocket import manager

router = APIRouter(prefix="/api/rates", tags=["rates"])

DANGEROUS_CSV_PREFIXES = ("=", "+", "-", "@", "\t", "\r", "\n")


def latest_snapshot(db: Session) -> RateSnapshot | None:
    return db.query(RateSnapshot).order_by(RateSnapshot.created_at.desc(), RateSnapshot.id.desc()).first()


def active_purity_rules(db: Session) -> list[PurityRule]:
    return db.query(PurityRule).filter(PurityRule.is_active.is_(True)).order_by(PurityRule.sort_order.asc()).all()


def current_rate_payload(db: Session) -> dict:
    return calculate_rate_response(latest_snapshot(db), active_purity_rules(db), get_settings_dict(db))


def history_query(db: Session, source: RateSource | None = None):
    query = db.query(RateSnapshot).order_by(RateSnapshot.created_at.desc(), RateSnapshot.id.desc())
    if source:
        query = query.filter(RateSnapshot.source == source)
    return query


def csv_text(value: str | None) -> str:
    text = value or ""
    if text.lstrip().startswith(DANGEROUS_CSV_PREFIXES):
        return f"'{text}"
    return text


@router.get("/current")
def current_rates(db: Session = Depends(get_db), current_user: User = Depends(require_admin)) -> dict:
    return current_rate_payload(db)


@router.post("/calculate-preview")
def calculate_preview(
    payload: RateUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> dict:
    snapshot = RateSnapshot(
        **payload.model_dump(),
        valid_until=datetime.now(timezone.utc) + timedelta(minutes=payload.validity_minutes),
        created_at=datetime.now(timezone.utc),
        created_by=current_user.id,
    )
    return calculate_rate_response(snapshot, active_purity_rules(db), get_settings_dict(db))


@router.get("/calculate-preview")
def calculate_preview_compat(
    gold_24k_per_10g: float = Query(gt=0),
    silver_per_kg: float = Query(gt=0),
    gold_premium_per_10g: float = 0,
    gold_margin_per_10g: float = 0,
    gold_buy_spread_per_10g: float = 0,
    gold_sell_spread_per_10g: float = 0,
    silver_premium_per_kg: float = 0,
    silver_margin_per_kg: float = 0,
    silver_buy_spread_per_kg: float = 0,
    silver_sell_spread_per_kg: float = 0,
    gst_enabled: bool = True,
    gst_percentage: float = 3,
    validity_minutes: int = 60,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> dict:
    payload = RateUpdateRequest(
        gold_24k_per_10g=gold_24k_per_10g,
        silver_per_kg=silver_per_kg,
        gold_premium_per_10g=gold_premium_per_10g,
        gold_margin_per_10g=gold_margin_per_10g,
        gold_buy_spread_per_10g=gold_buy_spread_per_10g,
        gold_sell_spread_per_10g=gold_sell_spread_per_10g,
        silver_premium_per_kg=silver_premium_per_kg,
        silver_margin_per_kg=silver_margin_per_kg,
        silver_buy_spread_per_kg=silver_buy_spread_per_kg,
        silver_sell_spread_per_kg=silver_sell_spread_per_kg,
        gst_enabled=gst_enabled,
        gst_percentage=gst_percentage,
        validity_minutes=validity_minutes,
    )
    return calculate_preview(payload, db, current_user)


@router.post("/update")
async def update_rates(
    payload: RateUpdateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> dict:
    old_snapshot = latest_snapshot(db)
    old_value = snapshot_dict(old_snapshot)
    valid_until = datetime.now(timezone.utc) + timedelta(minutes=payload.validity_minutes)
    snapshot = RateSnapshot(**payload.model_dump(), valid_until=valid_until, created_by=current_user.id)
    db.add(snapshot)
    db.flush()
    new_value = snapshot_dict(snapshot)
    add_audit_log(
        db,
        action="rate_update",
        entity_type="rate_snapshot",
        entity_id=snapshot.id,
        old_value=old_value,
        new_value=new_value,
        user_id=current_user.id,
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(snapshot)
    response = current_rate_payload(db)
    await manager.broadcast(response)
    return response


@router.get("/history")
def history(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    source: RateSource | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> dict:
    query = history_query(db, source)
    total = query.count()
    rows = query.offset(offset).limit(limit).all()
    return {"items": [snapshot_dict(row) for row in rows if snapshot_dict(row) is not None], "total": total, "limit": limit, "offset": offset}


@router.get("/history/export")
def export_history(
    request: Request,
    source: RateSource | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> StreamingResponse:
    rows = history_query(db, source).all()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "created_at",
            "source",
            "gold_24k_per_10g",
            "silver_per_kg",
            "gold_margin_per_10g",
            "gold_buy_spread_per_10g",
            "gold_sell_spread_per_10g",
            "gst_enabled",
            "gst_percentage",
            "valid_until",
            "notes",
        ]
    )
    for row in rows:
        writer.writerow(
            [
                row.created_at.isoformat(),
                csv_text(row.source),
                row.gold_24k_per_10g,
                row.silver_per_kg,
                row.gold_margin_per_10g,
                row.gold_buy_spread_per_10g,
                row.gold_sell_spread_per_10g,
                row.gst_enabled,
                row.gst_percentage,
                row.valid_until.isoformat(),
                csv_text(row.notes),
            ]
        )
    add_audit_log(
        db,
        action="export_history",
        entity_type="rate_snapshot",
        user_id=current_user.id,
        ip_address=client_ip(request),
        new_value={"rows": len(rows), "source": source},
    )
    db.commit()
    output.seek(0)
    headers = {"Content-Disposition": "attachment; filename=rate-history.csv"}
    return StreamingResponse(iter([output.getvalue()]), media_type="text/csv", headers=headers)
