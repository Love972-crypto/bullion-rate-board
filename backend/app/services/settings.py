from sqlalchemy.orm import Session

from app.models import Setting


def get_settings_dict(db: Session) -> dict[str, str]:
    return {row.key: row.value for row in db.query(Setting).order_by(Setting.key.asc()).all()}


def upsert_settings(db: Session, values: dict[str, str], user_id: int | None = None) -> dict[str, str]:
    for key, value in values.items():
        row = db.query(Setting).filter(Setting.key == key).first()
        if row is None:
            row = Setting(key=key, value=str(value), updated_by=user_id)
            db.add(row)
        else:
            row.value = str(value)
            row.updated_by = user_id
    db.flush()
    return get_settings_dict(db)
