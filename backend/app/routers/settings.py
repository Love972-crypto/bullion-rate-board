from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import PurityRule, Setting, User
from app.schemas import PurityRuleRead, PurityRuleWrite, SettingRead, SettingsUpdate
from app.services.audit import add_audit_log, client_ip
from app.services.settings import get_settings_dict, upsert_settings

router = APIRouter(tags=["settings"])


def ensure_unique_purity_name(db: Session, name: str, rule_id: int | None = None) -> None:
    query = db.query(PurityRule).filter(PurityRule.name.ilike(name.strip()))
    if rule_id is not None:
        query = query.filter(PurityRule.id != rule_id)
    if query.first() is not None:
        raise HTTPException(status_code=409, detail="A purity rule with this name already exists")


@router.get("/api/settings", response_model=list[SettingRead])
def list_settings(db: Session = Depends(get_db), current_user: User = Depends(require_admin)) -> list[Setting]:
    return db.query(Setting).order_by(Setting.key.asc()).all()


@router.put("/api/settings")
def update_settings(
    payload: SettingsUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> dict[str, str]:
    old_values = get_settings_dict(db)
    new_values = upsert_settings(db, payload.settings, current_user.id)
    add_audit_log(
        db,
        action="settings_update",
        entity_type="settings",
        old_value=old_values,
        new_value=new_values,
        user_id=current_user.id,
        ip_address=client_ip(request),
    )
    db.commit()
    return new_values


@router.get("/api/purity-rules", response_model=list[PurityRuleRead])
def list_purity_rules(db: Session = Depends(get_db), current_user: User = Depends(require_admin)) -> list[PurityRule]:
    return db.query(PurityRule).order_by(PurityRule.sort_order.asc(), PurityRule.karat.desc()).all()


@router.post("/api/purity-rules", response_model=PurityRuleRead)
def create_purity_rule(
    payload: PurityRuleWrite,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> PurityRule:
    ensure_unique_purity_name(db, payload.name)
    rule = PurityRule(**payload.model_dump())
    db.add(rule)
    db.flush()
    add_audit_log(
        db,
        action="purity_rule_create",
        entity_type="purity_rule",
        entity_id=rule.id,
        new_value=payload.model_dump(),
        user_id=current_user.id,
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(rule)
    return rule


@router.put("/api/purity-rules/{rule_id}", response_model=PurityRuleRead)
def update_purity_rule(
    rule_id: int,
    payload: PurityRuleWrite,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> PurityRule:
    rule = db.get(PurityRule, rule_id)
    if rule is None:
        raise HTTPException(status_code=404, detail="Purity rule not found")
    ensure_unique_purity_name(db, payload.name, rule_id)
    old_value = PurityRuleRead.model_validate(rule).model_dump()
    for key, value in payload.model_dump().items():
        setattr(rule, key, value)
    db.flush()
    add_audit_log(
        db,
        action="purity_rule_update",
        entity_type="purity_rule",
        entity_id=rule.id,
        old_value=old_value,
        new_value=payload.model_dump(),
        user_id=current_user.id,
        ip_address=client_ip(request),
    )
    db.commit()
    db.refresh(rule)
    return rule


@router.delete("/api/purity-rules/{rule_id}", status_code=204)
def delete_purity_rule(
    rule_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> None:
    rule = db.get(PurityRule, rule_id)
    if rule is None:
        raise HTTPException(status_code=404, detail="Purity rule not found")
    old_value = PurityRuleRead.model_validate(rule).model_dump()
    db.delete(rule)
    add_audit_log(
        db,
        action="purity_rule_delete",
        entity_type="purity_rule",
        entity_id=rule.id,
        old_value=old_value,
        user_id=current_user.id,
        ip_address=client_ip(request),
    )
    db.commit()
