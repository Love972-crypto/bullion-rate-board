from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import AuditLog, User
from app.schemas import AuditLogPage, AuditLogRead

router = APIRouter(prefix="/api/audit-logs", tags=["audit"])


@router.get("", response_model=AuditLogPage)
def list_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    action: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> AuditLogPage:
    query = db.query(AuditLog).order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
    if action:
        query = query.filter(AuditLog.action == action)
    total = query.count()
    rows = query.offset(offset).limit(limit).all()
    return AuditLogPage(items=[AuditLogRead.model_validate(row) for row in rows], total=total, limit=limit, offset=offset)
