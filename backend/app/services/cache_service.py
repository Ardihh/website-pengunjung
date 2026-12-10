"""Layanan cache in-memory untuk data sensor Home Assistant (refresh berkala 30 detik)."""

import asyncio
import logging
from contextlib import suppress
from datetime import datetime, timezone
from typing import Any

from app.models.greenhouse import (
    GreenhouseConfigEntry,
    GreenhouseListResponse,
    GreenhouseStatus,
    SensorReading,
)
from app.services.ha_client import HAClient
from app.services.whitelist import EntityWhitelist

logger = logging.getLogger(__name__)

# Metadata label dan satuan default dalam bahasa Indonesia untuk sensor standar hidroponik
SENSOR_METADATA: dict[str, tuple[str, str]] = {
    "suhu_air": ("Suhu Air", "°C"),
    "ph_air": ("pH Air", "pH"),
    "tds": ("TDS (Nutrisi)", "ppm"),
    "level_tandon": ("Level Tandon", "%"),
}

_UNAVAILABLE_STATES = {"unavailable", "unknown", "none", "null", ""}


def _format_indonesian_number(number: float) -> str:
    """Memformat angka desimal dengan koma sebagai pemisah desimal (contoh: 46,6)."""
    rounded = round(number, 2)
    if rounded.is_integer():
        return str(int(rounded))
    text = f"{rounded:.2f}".rstrip("0").rstrip(".")
    return text.replace(".", ",")


def _parse_iso_timestamp(raw: Any) -> datetime | None:
    """Mengurai timestamp ISO-8601 dari Home Assistant secara aman."""
    if not isinstance(raw, str) or not raw.strip():
        return None
    try:
        parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            return parsed.replace(tzinfo=timezone.utc)
        return parsed
    except ValueError:
        return None


class SensorCacheService:
    """Mengelola cache data sensor HA agar request pengunjung tidak langsung meneruskan ke HA."""

    def __init__(
        self,
        whitelist: EntityWhitelist,
        ha_client: HAClient,
        ttl_seconds: int = 30,
    ) -> None:
        self._whitelist = whitelist
        self._ha_client = ha_client
        self._ttl_seconds = ttl_seconds
        self._refresh_lock = asyncio.Lock()
        self._bg_task: asyncio.Task[None] | None = None
        self._cache_initialized = False
        self._last_cache_refresh: datetime | None = None
        self._snapshots: dict[str, GreenhouseStatus] = self._build_offline_snapshots()

    @property
    def ttl_seconds(self) -> int:
        return self._ttl_seconds

    @property
    def cache_initialized(self) -> bool:
        return self._cache_initialized

    @property
    def last_cache_refresh(self) -> datetime | None:
        return self._last_cache_refresh

    def _build_offline_snapshots(self) -> dict[str, GreenhouseStatus]:
        """Membangun snapshot awal berstatus offline sebelum data HA berhasil dimuat."""
        snapshots: dict[str, GreenhouseStatus] = {}
        for gh in self._whitelist.list_greenhouses():
            sensors = {
                sensor_key: self._make_unavailable_reading(sensor_key)
                for sensor_key in gh.sensors
            }
            snapshots[gh.id] = GreenhouseStatus(
                id=gh.id,
                name=gh.name,
                location=gh.location,
                camera_stream=gh.camera_stream,
                online=False,
                last_updated=None,
                sensors=sensors,
            )
        return snapshots

    @staticmethod
    def _sensor_label_and_default_unit(sensor_key: str) -> tuple[str, str | None]:
        if sensor_key in SENSOR_METADATA:
            return SENSOR_METADATA[sensor_key]
        return sensor_key.replace("_", " ").title(), None

    def _make_unavailable_reading(self, sensor_key: str) -> SensorReading:
        label, default_unit = self._sensor_label_and_default_unit(sensor_key)
        return SensorReading(
            key=sensor_key,
            label=label,
            value=None,
            unit=default_unit,
            formatted_value="Tidak tersedia",
            available=False,
            last_updated=None,
        )

    def _normalize_ha_state(
        self,
        sensor_key: str,
        payload: dict[str, Any] | BaseException,
    ) -> SensorReading:
        """Mengonversi payload mentah HA menjadi SensorReading terkurasi tanpa entity_id."""
        if isinstance(payload, BaseException):
            return self._make_unavailable_reading(sensor_key)

        label, default_unit = self._sensor_label_and_default_unit(sensor_key)
        raw_state = payload.get("state")
        state_str = "" if raw_state is None else str(raw_state).strip()

        attributes = payload.get("attributes")
        unit = default_unit
        if isinstance(attributes, dict):
            ha_unit = attributes.get("unit_of_measurement")
            if isinstance(ha_unit, str) and ha_unit.strip():
                unit = ha_unit.strip()

        last_updated = _parse_iso_timestamp(
            payload.get("last_updated") or payload.get("last_changed")
        )

        if state_str.lower() in _UNAVAILABLE_STATES:
            return SensorReading(
                key=sensor_key,
                label=label,
                value=None,
                unit=unit,
                formatted_value="Tidak tersedia",
                available=False,
                last_updated=last_updated,
            )

        parsed_value: float | str
        try:
            numeric = float(state_str)
            parsed_value = round(numeric, 2)
            value_text = _format_indonesian_number(numeric)
        except ValueError:
            parsed_value = state_str
            value_text = state_str

        formatted = f"{value_text} {unit}".strip() if unit else value_text
        return SensorReading(
            key=sensor_key,
            label=label,
            value=parsed_value,
            unit=unit,
            formatted_value=formatted,
            available=True,
            last_updated=last_updated,
        )

    def _build_greenhouse_snapshot(
        self,
        gh: GreenhouseConfigEntry,
        entity_results: dict[str, dict[str, Any] | BaseException],
        fetched_at: datetime,
    ) -> GreenhouseStatus:
        """Menyusun status satu greenhouse dari hasil pengambilan entity whitelist."""
        sensors: dict[str, SensorReading] = {}
        latest_sensor_time: datetime | None = None

        for sensor_key, entity_id in gh.sensors.items():
            raw_result = entity_results.get(
                entity_id, RuntimeError("Data sensor tidak ditemukan")
            )
            reading = self._normalize_ha_state(sensor_key, raw_result)
            sensors[sensor_key] = reading

            if reading.available and reading.last_updated is not None:
                if latest_sensor_time is None or reading.last_updated > latest_sensor_time:
                    latest_sensor_time = reading.last_updated

        online = any(sensor.available for sensor in sensors.values())
        last_updated = latest_sensor_time if online else None
        if online and last_updated is None:
            last_updated = fetched_at

        return GreenhouseStatus(
            id=gh.id,
            name=gh.name,
            location=gh.location,
            camera_stream=gh.camera_stream,
            online=online,
            last_updated=last_updated,
            sensors=sensors,
        )

    async def refresh_once(self) -> None:
        """Menyegarkan cache seluruh entity whitelist dari Home Assistant secara aman."""
        async with self._refresh_lock:
            unique_entities = sorted(self._whitelist.allowed_entities)
            results = await asyncio.gather(
                *(self._ha_client.get_entity_state(eid) for eid in unique_entities),
                return_exceptions=True,
            )

            entity_results = dict(zip(unique_entities, results))
            failed_count = sum(isinstance(res, BaseException) for res in results)
            if failed_count:
                logger.warning(
                    "Sebagian atau seluruh sensor HA gagal diperbarui (%d/%d tidak tersedia).",
                    failed_count,
                    len(unique_entities),
                )

            now = datetime.now(timezone.utc)
            new_snapshots: dict[str, GreenhouseStatus] = {}
            for gh in self._whitelist.list_greenhouses():
                new_snapshots[gh.id] = self._build_greenhouse_snapshot(
                    gh, entity_results, now
                )

            self._snapshots = new_snapshots
            self._last_cache_refresh = now
            self._cache_initialized = True

    async def _background_loop(self) -> None:
        """Loop latar belakang untuk memperbarui cache setiap `ttl_seconds`."""
        while True:
            await asyncio.sleep(self._ttl_seconds)
            try:
                await self.refresh_once()
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception(
                    "Terjadi kesalahan tak terduga saat memperbarui cache sensor."
                )

    async def start_background_refresh(self) -> None:
        """Melakukan refresh awal lalu menjalankan tugas penyegaran berkala di latar belakang."""
        try:
            await self.refresh_once()
        except Exception:
            logger.warning(
                "Refresh awal cache HA gagal; portal berjalan dengan status offline sementara."
            )

        if self._bg_task is None or self._bg_task.done():
            self._bg_task = asyncio.create_task(
                self._background_loop(), name="ha-sensor-cache-refresh"
            )

    async def stop_background_refresh(self) -> None:
        """Menghentikan tugas latar belakang saat aplikasi dimatikan."""
        if self._bg_task is not None:
            self._bg_task.cancel()
            with suppress(asyncio.CancelledError):
                await self._bg_task
            self._bg_task = None

    def get_all_greenhouses(self) -> GreenhouseListResponse:
        """Mengambil seluruh status greenhouse dari cache memori (tanpa memanggil HA)."""
        items = [
            self._snapshots[gh.id]
            for gh in self._whitelist.list_greenhouses()
            if gh.id in self._snapshots
        ]
        return GreenhouseListResponse(
            greenhouses=items,
            total=len(items),
            cache_ttl_seconds=self._ttl_seconds,
            last_cache_refresh=self._last_cache_refresh,
        )

    def get_greenhouse(self, gh_id: str) -> GreenhouseStatus:
        """Mengambil status satu greenhouse dari cache memori (tanpa memanggil HA)."""
        # Memvalidasi keberadaan ID pada whitelist (akan melempar GreenhouseNotFoundError jika tidak ada)
        self._whitelist.get_greenhouse(gh_id)
        return self._snapshots[gh_id]

    def format_curated_text(self, gh_id: str) -> str:
        """Menghasilkan ringkasan teks terkurasi untuk LLM (tanpa entity_id, IP, URL, atau token)."""
        status = self.get_greenhouse(gh_id)
        sensor_parts = [
            f"{reading.label.lower()}: {reading.formatted_value}"
            for reading in status.sensors.values()
        ]
        status_label = "Online" if status.online else "Offline"
        joined_sensors = " | ".join(sensor_parts)
        return (
            f"{status.name} ({status.location}) - Status: {status_label}"
            + (f" - {joined_sensors}" if joined_sensors else "")
        )
