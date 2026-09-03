from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


ALLOWED_SETTING_KEYS = {
    "store_name",
    "display_title",
    "currency_symbol",
    "default_validity_minutes",
    "rate_source",
    "mock_feed_enabled",
    "mock_feed_auto_apply",
    "mock_feed_interval_seconds",
    "fyers_feed_enabled",
    "fyers_auto_apply",
    "fyers_refresh_interval_seconds",
    "fyers_gold_symbol",
    "fyers_silver_symbol",
    "fyers_gold_ltp_to_10g_multiplier",
    "fyers_silver_ltp_to_kg_multiplier",
    "customer_disclaimer",
    "theme",
    "gst_percentage",
}

BOOLEAN_SETTING_KEYS = {"mock_feed_enabled", "mock_feed_auto_apply", "fyers_feed_enabled", "fyers_auto_apply"}


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    must_change_password: bool
    user: dict[str, Any]


class UserRead(BaseModel):
    id: int
    username: str
    full_name: str | None
    role: str
    must_change_password: bool

    model_config = ConfigDict(from_attributes=True)


RateSource = Literal["Manual", "Mock API", "Imported", "Fyers"]


class RateUpdateRequest(BaseModel):
    gold_24k_per_10g: float = Field(gt=0)
    silver_per_kg: float = Field(gt=0)
    gold_premium_per_10g: float = Field(default=0, ge=0)
    gold_margin_per_10g: float = Field(default=0, ge=0)
    gold_buy_spread_per_10g: float = Field(default=0, ge=0)
    gold_sell_spread_per_10g: float = Field(default=0, ge=0)
    silver_premium_per_kg: float = Field(default=0, ge=0)
    silver_margin_per_kg: float = Field(default=0, ge=0)
    silver_buy_spread_per_kg: float = Field(default=0, ge=0)
    silver_sell_spread_per_kg: float = Field(default=0, ge=0)
    gst_enabled: bool = True
    gst_percentage: float = Field(default=3, ge=0, le=28)
    validity_minutes: int = Field(default=60, ge=1, le=10080)
    notes: str | None = Field(default=None, max_length=1000)
    source: RateSource = "Manual"


class PurityRuleRead(BaseModel):
    id: int
    name: str
    karat: int
    factor: float
    is_active: bool
    sort_order: int

    model_config = ConfigDict(from_attributes=True)


class PurityRuleWrite(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    karat: int = Field(ge=1, le=24)
    factor: float = Field(gt=0, le=1)
    is_active: bool = True
    sort_order: int = 0

    @model_validator(mode="after")
    def normalize_name(self):
        self.name = self.name.strip().upper()
        return self


class SettingRead(BaseModel):
    key: str
    value: str

    model_config = ConfigDict(from_attributes=True)


class SettingsUpdate(BaseModel):
    settings: dict[str, str]

    @model_validator(mode="after")
    def validate_settings(self):
        unknown = sorted(set(self.settings) - ALLOWED_SETTING_KEYS)
        if unknown:
            raise ValueError(f"Unknown settings: {', '.join(unknown)}")
        normalized: dict[str, str] = {}
        for key, value in self.settings.items():
            text = str(value).strip()
            if key in BOOLEAN_SETTING_KEYS:
                lowered = text.lower()
                if lowered not in {"true", "false", "1", "0", "yes", "no", "on", "off"}:
                    raise ValueError(f"{key} must be a boolean")
                normalized[key] = "true" if lowered in {"true", "1", "yes", "on"} else "false"
            elif key in {"default_validity_minutes", "mock_feed_interval_seconds", "fyers_refresh_interval_seconds"}:
                number = int(text)
                if key == "default_validity_minutes" and not 1 <= number <= 10080:
                    raise ValueError("default_validity_minutes must be between 1 and 10080")
                if key == "mock_feed_interval_seconds" and not 5 <= number <= 3600:
                    raise ValueError("mock_feed_interval_seconds must be between 5 and 3600")
                if key == "fyers_refresh_interval_seconds" and not 1 <= number <= 3600:
                    raise ValueError("fyers_refresh_interval_seconds must be between 1 and 3600")
                normalized[key] = str(number)
            elif key in {"gst_percentage", "fyers_gold_ltp_to_10g_multiplier", "fyers_silver_ltp_to_kg_multiplier"}:
                number = float(text)
                if key == "gst_percentage" and not 0 <= number <= 28:
                    raise ValueError("gst_percentage must be between 0 and 28")
                if key != "gst_percentage" and not 0.000001 <= number <= 1000000:
                    raise ValueError(f"{key} must be between 0.000001 and 1000000")
                normalized[key] = str(number)
            else:
                if len(text) > 1000:
                    raise ValueError(f"{key} is too long")
                normalized[key] = text
        self.settings = normalized
        return self


class RateLockCreate(BaseModel):
    customer_name: str = Field(min_length=1, max_length=160)
    customer_mobile: str = Field(min_length=4, max_length=40)
    metal: Literal["gold", "silver"]
    purity: str | None = Field(default=None, max_length=40)
    locked_rate_per_gram: float = Field(gt=0)
    quantity_grams: float = Field(gt=0)
    validity_minutes: int = Field(default=30, ge=1, le=1440)
    notes: str | None = Field(default=None, max_length=1000)

    @model_validator(mode="after")
    def purity_required_for_gold(self):
        if self.metal == "gold" and not self.purity:
            raise ValueError("Purity is required for gold locks")
        return self


class RateLockRead(BaseModel):
    id: int
    customer_name: str
    customer_mobile: str
    metal: Literal["gold", "silver"]
    purity: str | None
    locked_rate_per_gram: float
    quantity_grams: float
    total_estimated_value: float
    valid_until: datetime
    status: Literal["active", "expired", "cancelled", "completed"]
    notes: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AuditLogRead(BaseModel):
    id: int
    action: str
    entity_type: str
    entity_id: str | None
    old_value: dict[str, Any] | None
    new_value: dict[str, Any] | None
    user_id: int | None
    ip_address: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AuditLogPage(BaseModel):
    items: list[AuditLogRead]
    total: int
    limit: int
    offset: int
