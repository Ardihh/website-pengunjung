"""Pengelola whitelist entity Home Assistant dari file konfigurasi YAML."""

from pathlib import Path

import yaml
from pydantic import ValidationError

from app.core.exceptions import ConfigurationError, GreenhouseNotFoundError
from app.models.greenhouse import (
    ENTITY_ID_PATTERN,
    GreenhouseConfigEntry,
    GreenhouseWhitelistConfig,
)


class EntityWhitelist:
    """Menyimpan daftar greenhouse dan entity_id HA yang diizinkan untuk dibaca."""

    def __init__(self, config: GreenhouseWhitelistConfig) -> None:
        self._greenhouses: dict[str, GreenhouseConfigEntry] = {
            gh.id: gh for gh in config.greenhouses
        }
        allowed: set[str] = set()
        for gh in config.greenhouses:
            allowed.update(gh.sensors.values())
        self._allowed_entities: frozenset[str] = frozenset(allowed)

    @classmethod
    def from_yaml_file(cls, path: Path) -> "EntityWhitelist":
        """Memuat dan memvalidasi whitelist entity dari file YAML."""
        if not path.exists():
            raise ConfigurationError(
                f"File konfigurasi whitelist tidak ditemukan: {path}"
            )

        try:
            raw_content = path.read_text(encoding="utf-8")
            parsed = yaml.safe_load(raw_content)
        except (OSError, yaml.YAMLError) as exc:
            raise ConfigurationError(
                f"Gagal membaca file YAML konfigurasi whitelist: {exc}"
            ) from exc

        if not isinstance(parsed, dict):
            raise ConfigurationError(
                "Format file konfigurasi whitelist harus berupa mapping YAML."
            )

        try:
            config = GreenhouseWhitelistConfig.model_validate(parsed)
        except ValidationError as exc:
            raise ConfigurationError(
                f"Validasi konfigurasi whitelist gagal: {exc}"
            ) from exc

        return cls(config)

    @property
    def allowed_entities(self) -> frozenset[str]:
        """Mengembalikan himpunan entity_id yang diizinkan (immutable)."""
        return self._allowed_entities

    def is_entity_allowed(self, entity_id: str) -> bool:
        """Memeriksa apakah entity_id memiliki format valid dan ada di whitelist."""
        if not isinstance(entity_id, str):
            return False
        if not ENTITY_ID_PATTERN.fullmatch(entity_id):
            return False
        return entity_id in self._allowed_entities

    def is_greenhouse_allowed(self, gh_id: str) -> bool:
        """Memeriksa apakah ID greenhouse terdaftar di whitelist."""
        return gh_id in self._greenhouses

    def get_greenhouse(self, gh_id: str) -> GreenhouseConfigEntry:
        """Mengambil konfigurasi satu greenhouse atau melempar GreenhouseNotFoundError."""
        entry = self._greenhouses.get(gh_id)
        if entry is None:
            raise GreenhouseNotFoundError(
                f"Greenhouse '{gh_id}' tidak terdaftar dalam konfigurasi."
            )
        return entry

    def list_greenhouses(self) -> list[GreenhouseConfigEntry]:
        """Mengembalikan seluruh daftar greenhouse sesuai urutan konfigurasi."""
        return list(self._greenhouses.values())
