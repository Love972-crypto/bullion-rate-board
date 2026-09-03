from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas import ChangePasswordRequest, LoginRequest, TokenResponse, UserRead
from app.security import create_access_token, hash_password, verify_password
from app.services.audit import add_audit_log, client_ip

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)) -> TokenResponse:
    user = db.query(User).filter(User.username == payload.username).first()
    ip = client_ip(request)
    if not user or not verify_password(payload.password, user.password_hash) or not user.is_active:
        add_audit_log(
            db,
            action="failed_login",
            entity_type="user",
            entity_id=payload.username,
            new_value={"username": payload.username},
            ip_address=ip,
        )
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")

    token = create_access_token(user.username)
    add_audit_log(db, action="login", entity_type="user", entity_id=user.id, user_id=user.id, ip_address=ip)
    db.commit()
    return TokenResponse(
        access_token=token,
        must_change_password=user.must_change_password,
        user=UserRead.model_validate(user).model_dump(),
    )


@router.get("/me", response_model=UserRead)
def me(current_user: User = Depends(get_current_user)) -> User:
    return current_user


@router.post("/logout")
def logout(request: Request, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, str]:
    add_audit_log(
        db,
        action="logout",
        entity_type="user",
        entity_id=current_user.id,
        user_id=current_user.id,
        ip_address=client_ip(request),
    )
    db.commit()
    return {"message": "Logged out"}


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")
    if payload.current_password == payload.new_password:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="New password must be different")
    current_user.password_hash = hash_password(payload.new_password)
    current_user.must_change_password = False
    add_audit_log(
        db,
        action="password_changed",
        entity_type="user",
        entity_id=current_user.id,
        user_id=current_user.id,
        ip_address=client_ip(request),
    )
    db.commit()
    return {"message": "Password changed"}
