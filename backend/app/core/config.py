"""Konfigurasi aplikasi berbasis pydantic-settings dan filter keamanan logging."""

import json
import logging
import re
from pathlib import Path
from typing import Any, Literal

from pydantic import AliasChoices, Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Konfigurasi global backend yang dibaca dari environment / file `.env`."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
        populate_by_name=True,
    )

    # Konfigurasi Home Assistant (token wajib disimpan dengan SecretStr)
    ha_base_url: str = Field(
        default="http://homeassistant.local:8123",
        validation_alias=AliasChoices("ha_base_url", "ha_url"),
        description="URL internal atau eksternal instance Home Assistant.",
    )
    ha_token: SecretStr = Field(
        default=SecretStr(""),
        description="Long-Lived Access Token Home Assistant dari .env.",
    )
    ha_request_timeout_seconds: float = Field(
        default=5.0,
        ge=0.5,
        le=30.0,
        description="Batas waktu tiap request HTTP GET ke Home Assistant (detik).",
    )
    ha_cache_ttl_seconds: int = Field(
        default=30,
        ge=5,
        le=3600,
        description="Interval penyegaran cache sensor Home Assistant (detik).",
    )

    # Konfigurasi aplikasi & whitelist
    app_env: str = Field(default="development")
    log_level: str = Field(default="INFO")
    greenhouse_config_path: str | None = Field(
        default=None,
        description="Path ke file YAML whitelist entity Home Assistant.",
    )

    # Konfigurasi gateway kamera go2rtc (Fase 3)
    go2rtc_url: str = Field(
        default="http://127.0.0.1:1984",
        description="URL internal layanan go2rtc (tidak pernah diekspos ke publik).",
    )
    go2rtc_timeout_seconds: float = Field(
        default=5.0,
        ge=1.0,
        le=30.0,
        description="Batas waktu request proxy ke layanan go2rtc (detik).",
    )

    # Konfigurasi abstraksi provider LLM & guardrail (Fase 4 & 5)
    llm_provider: Literal["ollama", "openai", "gemini"] = Field(
        default="ollama",
        description="Provider LLM aktif: ollama (lokal), openai (compatible), atau gemini.",
    )
    llm_model: str = Field(
        default="llama3.1:8b",
        min_length=1,
        max_length=128,
        description="Nama model LLM yang digunakan.",
    )
    ollama_base_url: str = Field(
        default="http://127.0.0.1:11434",
        description="Base URL server Ollama lokal atau pada host edge.",
    )
    cloud_llm_base_url: str = Field(
        default="https://api.openai.com/v1",
        description="Base URL API LLM cloud kompatibel OpenAI.",
    )
    cloud_llm_api_key: SecretStr = Field(
        default=SecretStr(""),
        description="API key untuk provider LLM cloud (kosongkan jika memakai Ollama).",
    )
    llm_timeout_seconds: float = Field(
        default=30.0,
        ge=1.0,
        le=120.0,
        description="Batas waktu pemanggilan inferensi LLM (detik).",
    )
    guardrail_config: Literal["A", "B", "C", "D", "E"] = Field(
        default="E",
        description="Tingkat konfigurasi guardrail studi ablasi (A sampai E).",
    )
    allow_guardrail_override: bool = Field(
        default=False,
        description="Izinkan override guardrail_config per request untuk studi ablasi Fase 6.",
    )
    rate_limit_per_minute: int = Field(
        default=10,
        ge=1,
        le=1000,
        description="Batas maksimal pesan chat per menit per sesi/IP pada lapisan 1.",
    )
    guardrail_max_input_length: int = Field(
        default=500,
        ge=50,
        le=4000,
        description="Batas panjang karakter input pengunjung pada lapisan 2 (Filter Input).",
    )
    sqlite_db_path: str = Field(
        default="./data/research_logs.db",
        description="Path database SQLite untuk menyimpan log penelitian /api/chat.",
    )

    @field_validator("guardrail_config", mode="before")
    @classmethod
    def normalize_guardrail_config(cls, value: Any) -> Any:
        """Menormalisasi huruf konfigurasi guardrail ke huruf besar."""
        if isinstance(value, str):
            return value.strip().upper()
        return value

    # Keamanan CORS (dibatasi ke domain portal pengunjung)
    cors_origins: str = Field(
        default="http://localhost:3000,http://127.0.0.1:3000",
        description="Daftar origin yang diizinkan oleh CORS, dipisah koma.",
    )

    @field_validator("ha_base_url", "go2rtc_url", "ollama_base_url", "cloud_llm_base_url")
    @classmethod
    def validate_http_url(cls, value: str) -> str:
        """Memastikan URL internal memakai skema http atau https yang valid."""
        cleaned = value.strip().rstrip("/")
        if not cleaned.startswith(("http://", "https://")):
            raise ValueError("URL layanan harus diawali dengan http:// atau https://")
        return cleaned

    def get_cors_origins(self) -> list[str]:
        """Mengurai daftar origin CORS menjadi list string yang bersih tanpa wildcard `*`."""
        raw = self.cors_origins.strip()
        if not raw:
            return []

        if raw.startswith("["):
            try:
                parsed: Any = json.loads(raw)
                if isinstance(parsed, list):
                    origins = [str(item).strip() for item in parsed if str(item).strip()]
                else:
                    origins = []
            except json.JSONDecodeError:
                origins = []
        else:
            origins = [item.strip() for item in raw.split(",") if item.strip()]

        # Tolak wildcard '*' demi kepatuhan aturan pembatasan CORS ke domain portal
        return [origin for origin in origins if origin != "*"]

    def resolve_greenhouse_config_path(self) -> Path:
        """Menentukan path file `greenhouses.yaml` baik di lingkungan lokal maupun Docker."""
        if self.greenhouse_config_path and self.greenhouse_config_path.strip():
            return Path(self.greenhouse_config_path.strip())

        candidates = [
            Path.cwd() / "config" / "greenhouses.yaml",
            Path.cwd().parent / "config" / "greenhouses.yaml",
            Path(__file__).resolve().parents[3] / "config" / "greenhouses.yaml",
        ]
        for candidate in candidates:
            if candidate.exists():
                return candidate
        return candidates[-1]

    def resolve_sqlite_db_path(self) -> Path:
        """Menentukan path SQLite log penelitian agar konsisten di lokal maupun Docker."""
        raw = self.sqlite_db_path.strip()
        path = Path(raw)
        if path.is_absolute():
            return path
        if raw.startswith("./data/") or raw == "data/research_logs.db":
            return Path(__file__).resolve().parents[3] / "data" / Path(raw).name
        return path


class SecretRedactingFilter(logging.Filter):
    """Filter logging untuk mencegah token HA atau header Bearer tertulis ke log."""

    _BEARER_PATTERN = re.compile(r"(Bearer\s+)[^\s\"']+", re.IGNORECASE)

    def __init__(self, secrets: list[str] | None = None) -> None:
        super().__init__()
        self._secrets = [s for s in (secrets or []) if s and len(s) >= 4]

    def _redact_text(self, text: str) -> str:
        redacted = self._BEARER_PATTERN.sub(r"\1[REDACTED]", text)
        for secret in self._secrets:
            if secret in redacted:
                redacted = redacted.replace(secret, "[REDACTED]")
        return redacted

    def filter(self, record: logging.LogRecord) -> bool:
        try:
            rendered = record.getMessage()
        except Exception:
            rendered = str(record.msg)
        record.msg = self._redact_text(rendered)
        record.args = None
        if record.exc_text:
            record.exc_text = self._redact_text(record.exc_text)
        return True


def configure_logging(settings: Settings) -> None:
    """Mengatur logging aplikasi dengan proteksi penyensoran token rahasia."""
    level = getattr(logging, settings.log_level.upper(), logging.INFO)
    logging.basicConfig(
        level=level,
        format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
    )

    secret_filter = SecretRedactingFilter(
        [
            settings.ha_token.get_secret_value(),
            settings.cloud_llm_api_key.get_secret_value(),
        ]
    )
    root_logger = logging.getLogger()
    for handler in root_logger.handlers:
        handler.addFilter(secret_filter)

    # Cegah httpx/httpcore mencetak URL internal HA dan entity_id mentah pada level INFO
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)
