"""Model data Pydantic untuk konfigurasi whitelist greenhouse dan status sensor terkurasi."""

import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

# Pola ketat untuk mencegah path traversal atau injeksi karakter khusus pada entity_id HA
ENTITY_ID_PATTERN = re.compile(r"^[a-zA-Z0-9_]+\.[a-zA-Z0-9_]+$")
GH_ID_PATTERN = re.compile(r"^[a-zA-Z0-9_-]{1,32}$")


class GreenhouseConfigEntry(BaseModel):
    """Definisi satu unit greenhouse dalam file whitelist `greenhouses.yaml`."""

    id: str = Field(..., description="Identifier publik greenhouse, mis. gh1.")
    name: str = Field(..., min_length=1, max_length=100)
    location: str = Field(..., min_length=1, max_length=150)
    sensors: dict[str, str] = Field(..., min_length=1)
    camera_stream: str = Field(..., min_length=1, max_length=64)

    @field_validator("id")
    @classmethod
    def validate_gh_id(cls, value: str) -> str:
        """Memastikan ID greenhouse hanya memakai karakter aman."""
        if not GH_ID_PATTERN.fullmatch(value):
            raise ValueError(f"ID greenhouse tidak valid: {value!r}")
        return value

    @field_validator("sensors")
    @classmethod
    def validate_sensor_entities(cls, sensors: dict[str, str]) -> dict[str, str]:
        """Memastikan setiap entity_id pada whitelist mengikuti format domain.object_id yang aman."""
        for sensor_key, entity_id in sensors.items():
            if not re.fullmatch(r"^[a-z0-9_]{1,48}$", sensor_key):
                raise ValueError(f"Nama kunci sensor tidak valid: {sensor_key!r}")
            if not isinstance(entity_id, str) or not ENTITY_ID_PATTERN.fullmatch(entity_id):
                raise ValueError(
                    f"Format entity_id tidak valid pada sensor '{sensor_key}': {entity_id!r}"
                )
        return sensors


class GreenhouseWhitelistConfig(BaseModel):
    """Struktur root file konfigurasi `greenhouses.yaml`."""

    greenhouses: list[GreenhouseConfigEntry] = Field(..., min_length=1)

    @model_validator(mode="after")
    def validate_unique_ids(self) -> "GreenhouseWhitelistConfig":
        """Memastikan tidak ada duplikasi ID greenhouse pada file konfigurasi."""
        seen: set[str] = set()
        for gh in self.greenhouses:
            if gh.id in seen:
                raise ValueError(f"Duplikasi ID greenhouse ditemukan: {gh.id}")
            seen.add(gh.id)
        return self


class SensorReading(BaseModel):
    """Representasi terkurasi satu sensor untuk pengunjung dan LLM (tanpa entity_id mentah)."""

    key: str
    label: str
    value: float | str | None = None
    unit: str | None = None
    formatted_value: str
    available: bool
    last_updated: datetime | None = None


class GreenhouseStatus(BaseModel):
    """Ringkasan status satu greenhouse yang aman untuk ditampilkan ke publik."""

    id: str
    name: str
    location: str
    camera_stream: str
    online: bool
    last_updated: datetime | None = None
    sensors: dict[str, SensorReading]


class GreenhouseListResponse(BaseModel):
    """Respons endpoint `GET /api/greenhouses`."""

    greenhouses: list[GreenhouseStatus]
    total: int
    cache_ttl_seconds: int
    last_cache_refresh: datetime | None = None


class HealthResponse(BaseModel):
    """Respons endpoint pemeriksaan kesehatan layanan backend."""

    status: Literal["ok"] = "ok"
    service: str = "agro-gateway"
    cache_initialized: bool
    last_cache_refresh: datetime | None = None
    greenhouse_count: int
    guardrail_config: Literal["A", "B", "C", "D", "E"] = "E"
