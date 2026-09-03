from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    app_name: str = "Bullion Rate Board"
    database_url: str = f"sqlite:///{BASE_DIR / 'bullion.db'}"
    jwt_secret: str = "change-me-local-development-secret"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 720
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    mock_feed_enabled: bool = False
    mock_feed_interval_seconds: int = 30
    fyers_client_id: str = ""
    fyers_secret_key: str = ""
    fyers_redirect_uri: str = "http://127.0.0.1:8000/api/integrations/fyers/callback"
    fyers_access_token: str = ""
    fyers_api_base: str = "https://api-t1.fyers.in"
    fyers_request_timeout_seconds: int = 10

    model_config = SettingsConfigDict(env_file=(BASE_DIR.parent / ".env", BASE_DIR / ".env"), extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
