"""Fixture bersama untuk pengujian unit backend gateway Home Assistant."""

import json
from pathlib import Path

import httpx
import pytest
from pydantic import SecretStr

from app.core.config import Settings
from app.services.ha_client import HAClient
from app.services.whitelist import EntityWhitelist

TEST_SECRET_TOKEN = "ha_token_rahasia_pengujian_123456"
TEST_HA_URL = "http://192.168.100.50:8123"


@pytest.fixture
def sample_yaml_path(tmp_path: Path) -> Path:
    """Membuat file whitelist greenhouses.yaml sementara untuk pengujian."""
    yaml_content = """
greenhouses:
  - id: gh1
    name: "Green House 1"
    location: "Lombok Timur Block 1"
    sensors:
      suhu_air: "sensor.gh1_suhu_air"
      ph_air: "sensor.gh1_ph_air"
      tds: "sensor.gh1_tds"
      level_tandon: "sensor.gh1_level_tandon"
    camera_stream: "gh1"

  - id: gh2
    name: "Green House 2"
    location: "Lombok Timur Block 2"
    sensors:
      suhu_air: "sensor.gh2_suhu_air"
      ph_air: "sensor.gh2_ph_air"
      tds: "sensor.gh2_tds"
      level_tandon: "sensor.gh2_level_tandon"
    camera_stream: "gh2"
"""
    config_file = tmp_path / "greenhouses.yaml"
    config_file.write_text(yaml_content.strip(), encoding="utf-8")
    return config_file


@pytest.fixture
def sample_whitelist(sample_yaml_path: Path) -> EntityWhitelist:
    """Memuat EntityWhitelist dari file YAML sementara."""
    return EntityWhitelist.from_yaml_file(sample_yaml_path)


@pytest.fixture
def test_settings(sample_yaml_path: Path, tmp_path: Path) -> Settings:
    """Konfigurasi Settings terisolasi untuk unit test."""
    return Settings(
        ha_base_url=TEST_HA_URL,
        ha_token=SecretStr(TEST_SECRET_TOKEN),
        ha_request_timeout_seconds=2.0,
        ha_cache_ttl_seconds=30,
        greenhouse_config_path=str(sample_yaml_path),
        sqlite_db_path=str(tmp_path / "test_research_logs.db"),
        guardrail_config="A",
        allow_guardrail_override=True,
        rate_limit_per_minute=10,
        guardrail_max_input_length=500,
        cors_origins="http://localhost:3000",
        app_env="test",
    )


class MockHARecorder:
    """Transport mock untuk merekam semua request HTTP yang benar-benar keluar menuju HA."""

    def __init__(self, state_overrides: dict[str, tuple[int, dict]] | None = None) -> None:
        self.recorded_requests: list[tuple[str, str, dict[str, str]]] = []
        self.state_overrides = state_overrides or {}

    def build_transport(self) -> httpx.MockTransport:
        default_states: dict[str, tuple[str, str]] = {
            "sensor.gh1_suhu_air": ("27.4", "°C"),
            "sensor.gh1_ph_air": ("6.2", "pH"),
            "sensor.gh1_tds": ("850", "ppm"),
            "sensor.gh1_level_tandon": ("82", "%"),
            "sensor.gh2_suhu_air": ("28.1", "°C"),
            "sensor.gh2_ph_air": ("6.5", "pH"),
            "sensor.gh2_tds": ("910", "ppm"),
            "sensor.gh2_level_tandon": ("75", "%"),
        }

        def handler(request: httpx.Request) -> httpx.Response:
            self.recorded_requests.append(
                (request.method, request.url.path, dict(request.headers))
            )
            entity_id = request.url.path.removeprefix("/api/states/")

            if entity_id in self.state_overrides:
                status_code, body = self.state_overrides[entity_id]
                return httpx.Response(status_code, json=body)

            if entity_id in default_states:
                value, unit = default_states[entity_id]
                payload = {
                    "entity_id": entity_id,
                    "state": value,
                    "attributes": {"unit_of_measurement": unit},
                    "last_updated": "2026-12-10T05:30:00+00:00",
                }
                return httpx.Response(200, content=json.dumps(payload).encode("utf-8"))

            return httpx.Response(404, json={"message": "Entity not found"})

        return httpx.MockTransport(handler)


@pytest.fixture
def ha_recorder() -> MockHARecorder:
    """Fixture perekam request HA untuk memverifikasi perilaku jaringan dan caching."""
    return MockHARecorder()


@pytest.fixture
def mock_ha_client(
    test_settings: Settings,
    sample_whitelist: EntityWhitelist,
    ha_recorder: MockHARecorder,
) -> HAClient:
    """HAClient dengan MockTransport agar tidak pernah menyentuh jaringan asli."""
    return HAClient(
        base_url=test_settings.ha_base_url,
        token=test_settings.ha_token,
        whitelist=sample_whitelist,
        timeout_seconds=test_settings.ha_request_timeout_seconds,
        transport=ha_recorder.build_transport(),
    )
