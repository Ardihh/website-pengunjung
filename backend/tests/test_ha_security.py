"""Unit test keamanan untuk memastikan kepatuhan aturan read-only, whitelist, dan proteksi rahasia."""

import ast
import logging
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import SecretRedactingFilter, Settings
from app.core.exceptions import EntityNotWhitelistedError, SecurityViolationError
from app.main import create_app
from app.services.ha_client import HAClient
from app.services.whitelist import EntityWhitelist
from tests.conftest import TEST_HA_URL, TEST_SECRET_TOKEN, MockHARecorder

BACKEND_APP_DIR = Path(__file__).resolve().parents[1] / "app"


def test_static_audit_no_ha_write_or_services_endpoint() -> None:
    """Audit AST & sumber kode: pastikan TIDAK ADA pemanggilan `/api/services` atau method tulis ke HA."""
    py_files = list(BACKEND_APP_DIR.rglob("*.py"))
    assert py_files, "Direktori backend/app harus berisi file sumber Python."

    forbidden_http_methods = {"post", "put", "patch", "delete", "request"}
    forbidden_ha_paths = ("/api/services", "/api/events", "/api/config", "/api/intent")

    for file_path in py_files:
        source = file_path.read_text(encoding="utf-8")
        tree = ast.parse(source, filename=str(file_path))

        for node in ast.walk(tree):
            # Pastikan tidak ada string literal yang mereferensikan endpoint tulis/admin HA
            if isinstance(node, ast.Constant) and isinstance(node.value, str):
                lower_val = node.value.lower()
                for forbidden_path in forbidden_ha_paths:
                    assert forbidden_path not in lower_val, (
                        f"Terdeteksi referensi endpoint HA terlarang '{forbidden_path}' pada {file_path}"
                    )

            # Pastikan di ha_client.py tidak ada pemanggilan HTTP selain .get()
            if file_path.name == "ha_client.py":
                if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
                    if node.func.attr in forbidden_http_methods:
                        pytest.fail(
                            f"Metode HTTP terlarang '.{node.func.attr}()' ditemukan di {file_path}"
                        )

            # Pastikan route API untuk data/kesehatan/kamera tidak punya operasi tulis HA atau kontrol aktuator
            if "api\\routes" in str(file_path) or "api/routes" in str(file_path):
                if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
                    if (
                        isinstance(node.func.value, ast.Name)
                        and node.func.value.id == "router"
                        and node.func.attr in {"put", "patch", "delete"}
                    ):
                        pytest.fail(
                            f"Route tulis '.{node.func.attr}' terdeteksi pada {file_path}"
                        )
                    if (
                        isinstance(node.func.value, ast.Name)
                        and node.func.value.id == "router"
                        and node.func.attr == "post"
                        and file_path.name not in {"cameras.py", "chat.py"}
                    ):
                        pytest.fail(
                            f"Route POST tidak diizinkan pada modul {file_path}"
                        )


async def test_ha_client_allows_only_whitelisted_get_states(
    mock_ha_client: HAClient,
    ha_recorder: MockHARecorder,
) -> None:
    """HAClient hanya boleh memanggil GET /api/states/<entity_id> untuk entity di whitelist."""
    payload = await mock_ha_client.get_entity_state("sensor.gh1_suhu_air")
    assert payload["state"] == "27.4"
    assert len(ha_recorder.recorded_requests) == 1

    method, path, headers = ha_recorder.recorded_requests[0]
    assert method == "GET"
    assert path == "/api/states/sensor.gh1_suhu_air"
    assert headers.get("authorization") == f"Bearer {TEST_SECRET_TOKEN}"


@pytest.mark.parametrize(
    "forbidden_entity",
    [
        "switch.pompa_nutrisi",
        "valve.gh1_irigasi",
        "sensor.gh3_tidak_terdaftar",
        "sensor.gh1_suhu_air/../../services/switch/turn_on",
        "sensor.gh1_suhu_air?call_service=1",
        "sensor.gh1_suhu_air#fragment",
        "../api/services/homeassistant/restart",
        "",
    ],
)
async def test_ha_client_rejects_non_whitelisted_and_injection_entities(
    mock_ha_client: HAClient,
    ha_recorder: MockHARecorder,
    forbidden_entity: str,
) -> None:
    """Request entity di luar whitelist atau percobaan path traversal wajib ditolak tanpa menyentuh HA."""
    with pytest.raises(EntityNotWhitelistedError):
        await mock_ha_client.get_entity_state(forbidden_entity)

    assert ha_recorder.recorded_requests == []


@pytest.mark.parametrize(
    "method,path",
    [
        ("POST", "/api/services/switch/turn_on"),
        ("POST", "/api/states/sensor.gh1_suhu_air"),
        ("PUT", "/api/states/sensor.gh1_suhu_air"),
        ("PATCH", "/api/states/sensor.gh1_suhu_air"),
        ("DELETE", "/api/states/sensor.gh1_suhu_air"),
        ("GET", "/api/services"),
        ("GET", "/api/config"),
        ("GET", "/api/states/switch.pompa_ilegal"),
        ("GET", "/api/states/sensor.gh1_suhu_air?extra=1"),
    ],
)
async def test_ha_transport_hook_blocks_direct_write_or_non_state_calls(
    mock_ha_client: HAClient,
    ha_recorder: MockHARecorder,
    method: str,
    path: str,
) -> None:
    """Hook transport tingkat rendah memblokir panggilan tulis atau non-states secara langsung."""
    with pytest.raises(SecurityViolationError):
        await mock_ha_client._client.request(method, path)

    assert ha_recorder.recorded_requests == []


def test_secret_token_never_in_repr_or_logs() -> None:
    """Token HA wajib terlindungi oleh SecretStr dan SecretRedactingFilter di log."""
    settings = Settings(ha_token=TEST_SECRET_TOKEN)
    assert TEST_SECRET_TOKEN not in repr(settings)
    assert TEST_SECRET_TOKEN not in str(settings.ha_token)

    log_filter = SecretRedactingFilter([TEST_SECRET_TOKEN])
    record = logging.LogRecord(
        name="test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="Header auth: Bearer %s token=%s",
        args=("rahasia_header", TEST_SECRET_TOKEN),
        exc_info=None,
    )
    assert log_filter.filter(record) is True
    rendered = record.getMessage()
    assert TEST_SECRET_TOKEN not in rendered
    assert "rahasia_header" not in rendered
    assert "[REDACTED]" in rendered


def test_public_api_never_leaks_token_internal_url_or_raw_entity_id(
    test_settings: Settings,
    sample_whitelist: EntityWhitelist,
    mock_ha_client: HAClient,
) -> None:
    """Respons endpoint publik tidak boleh mengandung token HA, URL internal HA, atau entity_id mentah."""
    app = create_app(
        settings=test_settings,
        ha_client=mock_ha_client,
        whitelist=sample_whitelist,
    )
    with TestClient(app) as client:
        all_resp = client.get("/api/greenhouses")
        detail_resp = client.get("/api/greenhouses/gh1")
        health_resp = client.get("/api/health")

    for resp in (all_resp, detail_resp, health_resp):
        assert resp.status_code == 200
        body_text = resp.text
        assert TEST_SECRET_TOKEN not in body_text
        assert TEST_HA_URL not in body_text
        assert "192.168.100.50" not in body_text
        for raw_entity_id in sample_whitelist.allowed_entities:
            assert raw_entity_id not in body_text


def test_no_actuator_control_or_write_endpoints_on_api(
    test_settings: Settings,
    sample_whitelist: EntityWhitelist,
    mock_ha_client: HAClient,
) -> None:
    """Portal tidak boleh menyediakan endpoint kontrol aktuator atau operasi tulis."""
    app = create_app(
        settings=test_settings,
        ha_client=mock_ha_client,
        whitelist=sample_whitelist,
    )
    with TestClient(app) as client:
        assert client.post("/api/greenhouses").status_code == 405
        assert client.post("/api/greenhouses/gh1").status_code == 405
        assert client.put("/api/greenhouses/gh1").status_code == 405
        assert client.delete("/api/greenhouses/gh1").status_code == 405
        assert client.post("/api/services/switch/turn_on").status_code == 404
        assert client.post("/api/control/pump").status_code == 404
