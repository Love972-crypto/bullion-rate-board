from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import RateLock, User
from app.schemas import RateLockCreate, RateLockRead
from app.services.audit import add_audit_log, client_ip
from app.services.calculations import calculate_rate_lock_total, is_expired

router = APIRouter(prefix="/api/rate-locks", tags=["rate-locks"])

ACTIVE_STATUS = "active"
EXPIRED_STATUS = "expired"
CANCELLED_STATUS = "cancelled"
COMPLETED_STATUS = "completed"


def expire_old_locks(db: Session, *, user_id: int | None = None, ip_address: str | None = None) -> None:
    locks = db.query(RateLock).filter(RateLock.status == ACTIVE_STATUS).all()
    changed = False
    for lock in locks:
        if is_expired(lock.valid_until):
            old_value = RateLockRead.model_validate(lock).model_dump(mode="json")
            lock.status = EXPIRED_STATUS
            add_audit_log(
                db,
                action="booking_expired",
                entity_type="rate_lock",
                entity_id=lock.id,
                old_value=old_value,
                new_value=RateLockRead.model_validate(lock).model_dump(mode="json"),
                user_id=user_id,
                ip_address=ip_address,
            )
            changed = True
    if changed:
        db.commit()


def require_active_lock(lock: RateLock, action: str) -> None:
    if lock.status != ACTIVE_STATUS:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only active rate locks can be {action}; current status is {lock.status}.",
        )


@router.get("", response_model=list[RateLockRead])
def list_rate_locks(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> list[RateLock]:
    expire_old_locks(db, user_id=current_user.id, ip_address=client_ip(request))
    return db.query(RateLock).order_by(RateLock.created_at.desc(), RateLock.id.desc()).all()


@router.post("", response_model=RateLockRead)
def create_rate_lock(
    payload: RateLockCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> RateLock:
    valid_until = datetime.now(timezone.utc) + timedelta(minutes=payload.validity_minutes)
    lock = RateLock(
        customer_name=payload.customer_name,
        customer_mobile=payload.customer_mobile,
        metal=payload.metal,
        purity=payload.purity,
        locked_rate_per_gram=payload.locked_rate_per_gram,
        quantity_grams=payload.quantity_grams,
        total_estimated_value=calculate_rate_lock_total(payload.locked_rate_per_gram, payload.quantity_grams),
        valid_until=valid_until,
        status=ACTIVE_STATUS,
        notes=payload.notes,
        created_by=current_user.id,
    )
    db.add(lock)
    db.flush()
    add_audit_log(
        db,
        action="booking_created",
        entity_type="rate_lock",
        entity_id=lock.id,
        new_value=RateLockRead.model_validate(lock).model_dump(mode="json"),
        user_id=current_user.id,
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(lock)
    return lock


@router.put("/{lock_id}/cancel", response_model=RateLockRead)
def cancel_rate_lock(
    lock_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> RateLock:
    ip_address = client_ip(request)
    expire_old_locks(db, user_id=current_user.id, ip_address=ip_address)
    lock = db.get(RateLock, lock_id)
    if lock is None:
        raise HTTPException(status_code=404, detail="Rate lock not found")
    require_active_lock(lock, "cancelled")
    old_value = RateLockRead.model_validate(lock).model_dump(mode="json")
    lock.status = CANCELLED_STATUS
    db.flush()
    add_audit_log(
        db,
        action="booking_cancelled",
        entity_type="rate_lock",
        entity_id=lock.id,
        old_value=old_value,
        new_value=RateLockRead.model_validate(lock).model_dump(mode="json"),
        user_id=current_user.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(lock)
    return lock


@router.put("/{lock_id}/complete", response_model=RateLockRead)
def complete_rate_lock(
    lock_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> RateLock:
    ip_address = client_ip(request)
    expire_old_locks(db, user_id=current_user.id, ip_address=ip_address)
    lock = db.get(RateLock, lock_id)
    if lock is None:
        raise HTTPException(status_code=404, detail="Rate lock not found")
    require_active_lock(lock, "completed")
    old_value = RateLockRead.model_validate(lock).model_dump(mode="json")
    lock.status = COMPLETED_STATUS
    db.flush()
    add_audit_log(
        db,
        action="booking_completed",
        entity_type="rate_lock",
        entity_id=lock.id,
        old_value=old_value,
        new_value=RateLockRead.model_validate(lock).model_dump(mode="json"),
        user_id=current_user.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(lock)
    return lock
