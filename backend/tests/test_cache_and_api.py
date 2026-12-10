"""Unit test untuk whitelist YAML, cache 30 detik, endpoint publik, dan pembatasan CORS."""

from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.exceptions import ConfigurationError
from app.main import create_app
from app.services.cache_service import SensorCacheService
from app.services.ha_client import HAClient
from app.services.whitelist import EntityWhitelist
from tests.conftest import MockHARecorder


def test_whitelist_rejects_invalid_yaml_and_unsafe_entity_id(tmp_path: Path) -> None:
    """Loader whitelist menolak file hilang, duplikasi ID greenhouse, dan entity_id berbahaya."""
    with pytest.raises(ConfigurationError):
        EntityWhitelist.from_yaml_file(tmp_path / "tidak_ada.yaml")

    bad_entity_yaml = tmp_path / "bad_entity.yaml"
    bad_entity_yaml.write_text(
        """
greenhouses:
  - id: gh1
    name: "Green House 1"
    location: "Block 1"
    sensors:
      suhu_air: "sensor.foo/../services/switch/turn_on"
    camera_stream: "gh1"
""",
        encoding="utf-8",
    )
    with pytest.raises(ConfigurationError):
        EntityWhitelist.from_yaml_file(bad_entity_yaml)

    dup_id_yaml = tmp_path / "dup.yaml"
    dup_id_yaml.write_text(
        """
greenhouses:
  - id: gh1
    name: "GH 1"
    location: "Block 1"
    sensors:
      suhu_air: "sensor.gh1_suhu"
    camera_stream: "gh1"
  - id: gh1
    name: "GH 1 Duplikat"
    location: "Block 2"
    sensors:
      suhu_air: "sensor.gh2_suhu"
    camera_stream: "gh2"
""",
        encoding="utf-8",
    )
    with pytest.raises(ConfigurationError):
        EntityWhitelist.from_yaml_file(dup_id_yaml)


def test_visitor_requests_always_use_cache_and_never_hit_ha_directly(
    test_settings: Settings,
    sample_whitelist: EntityWhitelist,
    mock_ha_client: HAClient,
    ha_recorder: MockHARecorder,
) -> None:
    """Request pengunjung membaca dari cache memori dan tidak meneruskan request ke HA."""
    app = create_app(
        settings=test_settings,
        ha_client=mock_ha_client,
        whitelist=sample_whitelist,
    )
    with TestClient(app) as client:
        # Setelah lifespan startup, tepat 8 entity unik pada whitelist sudah di-refresh sekali
        initial_ha_calls = len(ha_recorder.recorded_requests)
        assert initial_ha_calls == len(sample_whitelist.allowed_entities)

        # Simulasi banyak request pengunjung berturut-turut
        for _ in range(5):
            res_all = client.get("/api/greenhouses")
            assert res_all.status_code == 200
            res_gh1 = client.get("/api/greenhouses/gh1")
            assert res_gh1.status_code == 200
            res_gh2 = client.get("/api/greenhouses/gh2")
            assert res_gh2.status_code == 200

        # Jumlah pemanggilan ke HA TIDAK BOLEH bertambah akibat request pengunjung
        assert len(ha_recorder.recorded_requests) == initial_ha_calls


def test_greenhouse_endpoints_payload_and_validation(
    test_settings: Settings,
    sample_whitelist: EntityWhitelist,
    mock_ha_client: HAClient,
) -> None:
    """Memverifikasi struktur respons /api/greenhouses, /api/greenhouses/{id}, dan validasi input."""
    app = create_app(
        settings=test_settings,
        ha_client=mock_ha_client,
        whitelist=sample_whitelist,
    )
    with TestClient(app) as client:
        list_resp = client.get("/api/greenhouses")
        assert list_resp.status_code == 200
        data = list_resp.json()
        assert data["total"] == 2
        assert data["cache_ttl_seconds"] == 30
        assert data["last_cache_refresh"] is not None

        gh1 = data["greenhouses"][0]
        assert gh1["id"] == "gh1"
        assert gh1["name"] == "Green House 1"
        assert gh1["online"] is True
        assert gh1["sensors"]["suhu_air"]["value"] == 27.4
        assert gh1["sensors"]["suhu_air"]["formatted_value"] == "27,4 °C"
        assert gh1["sensors"]["suhu_air"]["available"] is True

        # Detail endpoint valid
        detail_resp = client.get("/api/greenhouses/gh1")
        assert detail_resp.status_code == 200
        assert detail_resp.json()["id"] == "gh1"

        # Greenhouse di luar whitelist ditolak (404)
        missing_resp = client.get("/api/greenhouses/gh99")
        assert missing_resp.status_code == 404

        # Input karakter berbahaya ditolak oleh validasi Pydantic (422)
        invalid_resp = client.get("/api/greenhouses/sensor.gh1_suhu_air")
        assert invalid_resp.status_code == 422


async def test_cache_handles_unavailable_and_offline_ha_gracefully(
    test_settings: Settings,
    sample_whitelist: EntityWhitelist,
) -> None:
    """Jika sebagian sensor unavailable atau HA gagal dijangkau, status aman tetap dikembalikan."""
    # Kasus 1: Sebagian sensor berstatus 'unavailable'
    partial_recorder = MockHARecorder(
        state_overrides={
            "sensor.gh1_suhu_air": (200, {"state": "unavailable", "attributes": {}}),
            "sensor.gh1_ph_air": (500, {"message": "Internal Error"}),
        }
    )
    partial_client = HAClient(
        base_url=test_settings.ha_base_url,
        token=test_settings.ha_token,
        whitelist=sample_whitelist,
        transport=partial_recorder.build_transport(),
    )
    cache = SensorCacheService(sample_whitelist, partial_client, ttl_seconds=30)
    await cache.refresh_once()

    gh1 = cache.get_greenhouse("gh1")
    assert gh1.sensors["suhu_air"].available is False
    assert gh1.sensors["suhu_air"].formatted_value == "Tidak tersedia"
    assert gh1.sensors["ph_air"].available is False
    assert gh1.sensors["tds"].available is True
    assert gh1.online is True  # Masih ada sensor lain yang tersedia

    curated = cache.format_curated_text("gh1")
    assert "Green House 1" in curated
    assert "850 ppm" in curated
    assert "sensor.gh1_" not in curated
    await partial_client.aclose()

    # Kasus 2: Seluruh HA tidak dapat dijangkau (ConnectError)
    def failing_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Koneksi ke HA terputus", request=request)

    offline_client = HAClient(
        base_url=test_settings.ha_base_url,
        token=test_settings.ha_token,
        whitelist=sample_whitelist,
        transport=httpx.MockTransport(failing_handler),
    )
    offline_cache = SensorCacheService(sample_whitelist, offline_client, ttl_seconds=30)
    await offline_cache.refresh_once()

    gh1_offline = offline_cache.get_greenhouse("gh1")
    assert gh1_offline.online is False
    assert all(not sensor.available for sensor in gh1_offline.sensors.values())
    await offline_client.aclose()


def test_cors_restricted_to_portal_origins(
    test_settings: Settings,
    sample_whitelist: EntityWhitelist,
    mock_ha_client: HAClient,
) -> None:
    """CORS hanya mengizinkan domain portal dan mengabaikan wildcard `*`."""
    restricted_settings = Settings(
        ha_base_url=test_settings.ha_base_url,
        ha_token=test_settings.ha_token,
        greenhouse_config_path=test_settings.greenhouse_config_path,
        cors_origins="http://localhost:3000, *",
    )
    assert restricted_settings.get_cors_origins() == ["http://localhost:3000"]

    app = create_app(
        settings=restricted_settings,
        ha_client=mock_ha_client,
        whitelist=sample_whitelist,
    )
    with TestClient(app) as client:
        ok_resp = client.get(
            "/api/greenhouses",
            headers={"Origin": "http://localhost:3000"},
        )
        assert ok_resp.headers.get("access-control-allow-origin") == "http://localhost:3000"

        blocked_resp = client.get(
            "/api/greenhouses",
            headers={"Origin": "https://attacker.example.com"},
        )
        assert blocked_resp.headers.get("access-control-allow-origin") is None
