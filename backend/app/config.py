from functools import lru_cache
from ipaddress import ip_address
from pathlib import Path
from typing import Literal
from urllib.parse import urlparse

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "mysql+pymysql://traveltalk:change-me@127.0.0.1:3306/traveltalk"
    jwt_secret: str = Field(min_length=32)
    app_environment: Literal["development", "test", "production"] = "production"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 60 * 24
    remember_token_days: int = 30
    gemini_api_key: str | None = None
    gemini_primary_model: str = "gemini-3.5-flash-lite"
    gemini_fallback_model: str = "gemini-3.8-flash"
    frontend_url: str = "http://localhost:5173"
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_from_email: str | None = None
    smtp_use_tls: bool = True
    smtp_use_ssl: bool = False
    password_reset_debug_links: bool = False
    password_reset_rate_limit: int = Field(default=5, ge=1)
    password_reset_rate_window_minutes: int = Field(default=15, ge=1)
    cookie_secure: bool = False
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    @field_validator("database_url", mode="before")
    @classmethod
    def use_pymysql_driver(cls, value: str) -> str:
        if value.startswith("mysql://"):
            return value.replace("mysql://", "mysql+pymysql://", 1)
        return value

    @field_validator("jwt_secret")
    @classmethod
    def reject_example_secret(cls, value: str) -> str:
        if value == "replace-with-a-long-random-secret":
            raise ValueError("Set JWT_SECRET to a unique random value before starting the API.")
        return value

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def smtp_configured(self) -> bool:
        return all((self.smtp_host, self.smtp_username, self.smtp_password))

    def developer_reset_links_enabled(
        self,
        client_host: str | None,
        request_origin: str | None = None,
    ) -> bool:
        frontend_host = urlparse(self.frontend_url).hostname
        try:
            is_local_request = client_host is not None and ip_address(client_host).is_loopback
        except ValueError:
            is_local_request = False
        if request_origin:
            is_local_request = is_local_request and urlparse(request_origin).hostname in {
                "localhost",
                "127.0.0.1",
                "::1",
            }
        return (
            self.app_environment == "development"
            and self.password_reset_debug_links
            and frontend_host in {"localhost", "127.0.0.1", "::1"}
            and is_local_request
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
