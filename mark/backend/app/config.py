"""Settings, read from environment variables (or backend/.env in development)."""

from functools import lru_cache

from cryptography.fernet import Fernet
from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    secret_key: str
    encryption_key: str
    database_url: str

    openai_api_key: str = ""
    openai_base_url: str | None = None  # only for tests
    openai_model: str = "gpt-6.1-terra"
    openai_reasoning_effort: str = "low"
    openai_transcribe_model: str = "gpt-transcribe"
    openai_voice_model: str = "gpt-realtime-2.1-mini"
    openai_call_model: str = "gpt-realtime-2.1"

    frontend_origins: str = "http://localhost:5173"
    public_url: str = Field("http://localhost:8000", validation_alias=AliasChoices("PUBLIC_URL", "RENDER_EXTERNAL_URL"))  # Render sets the second one
    allow_registration: bool = False

    google_client_id: str = ""
    google_client_secret: str = ""
    whatsapp_graph_version: str = "v23.0"

    access_token_minutes: int = 30
    refresh_token_days: int = 14
    confirm_timeout_seconds: int = 120
    max_tool_rounds: int = 16

    @field_validator("secret_key")
    @classmethod
    def _long_secret(cls, value):
        if len(value) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters")
        return value

    @field_validator("encryption_key")
    @classmethod
    def _valid_fernet(cls, value):
        value = value.replace("+", "-").replace("/", "_")  # keys made by a host's generator use the other base64 alphabet
        Fernet(value)
        return value

    @field_validator("database_url")
    @classmethod
    def _use_psycopg(cls, value):
        """Hosts hand out postgres:// or postgresql:// addresses; SQLAlchemy needs the driver named."""
        scheme, _, rest = value.partition("://")
        return f"postgresql+psycopg://{rest}" if scheme in ("postgres", "postgresql") else value

    @field_validator("openai_base_url")
    @classmethod
    def _blank_is_none(cls, value):
        return value or None

    @property
    def origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.frontend_origins.split(",") if o.strip()]

    @property
    def base_url(self) -> str:
        return self.public_url.rstrip("/")


@lru_cache
def get_settings() -> Settings:
    return Settings()
