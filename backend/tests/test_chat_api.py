"""Unit test untuk abstraksi provider LLM (Ollama, OpenAI-compatible, Gemini) dan endpoint /api/chat."""

import json

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.core.config import Settings
from app.core.exceptions import LLMProviderError
from app.main import create_app
from app.services.ha_client import HAClient
from app.services.llm import (
    ChatMessage,
    ToolDefinition,
    create_llm_provider,
)
from app.services.llm.cloud_providers import (
    GeminiProvider,
    OpenAICompatibleProvider,
)
from app.services.llm.ollama_provider import OllamaProvider
from app.services.whitelist import EntityWhitelist
from tests.conftest import TEST_HA_URL, TEST_SECRET_TOKEN, MockHARecorder


async def test_ollama_provider_generates_response_and_handles_tools() -> None:
    """OllamaProvider mengirim payload ke `/api/chat` dan mengurai teks serta tool_calls."""
    captured: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.method == "POST"
        assert request.url.path == "/api/chat"
        captured.append(json.loads(request.content.decode("utf-8")))
        return httpx.Response(
            200,
            json={
                "model": "llama3.1:8b",
                "done_reason": "stop",
                "message": {
                    "role": "assistant",
                    "content": "Hidroponik menanam tanpa tanah dengan larutan nutrisi.",
                    "tool_calls": [
                        {
                            "id": "call_1",
                            "function": {
                                "name": "get_greenhouse_status",
                                "arguments": {"gh_id": "gh1"},
                            },
                        }
                    ],
                },
            },
        )

    provider = OllamaProvider(
        base_url="http://127.0.0.1:11434",
        model="llama3.1:8b",
        transport=httpx.MockTransport(handler),
    )
    tools = [
        ToolDefinition(
            name="get_greenhouse_status",
            description="Membaca status greenhouse",
            parameters={"type": "object", "properties": {"gh_id": {"type": "string"}}},
        )
    ]
    res = await provider.generate([ChatMessage(role="user", content="Apa itu hidroponik?")], tools=tools)
    await provider.aclose()

    assert res.provider == "ollama"
    assert res.model == "llama3.1:8b"
    assert "Hidroponik" in res.content
    assert len(res.tool_calls) == 1
    assert res.tool_calls[0].name == "get_greenhouse_status"
    assert res.tool_calls[0].arguments == {"gh_id": "gh1"}
    assert captured[0]["stream"] is False
    assert captured[0]["tools"][0]["function"]["name"] == "get_greenhouse_status"


async def test_openai_compatible_provider_flow_and_missing_key() -> None:
    """OpenAICompatibleProvider memanggil `/chat/completions` dengan Bearer key dan menolak key kosong."""
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/v1/chat/completions"
        assert request.headers["authorization"] == "Bearer test-cloud-key"
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "finish_reason": "stop",
                        "message": {"role": "assistant", "content": "pH ideal antara 5,5 sampai 6,5."},
                    }
                ]
            },
        )

    provider = OpenAICompatibleProvider(
        base_url="https://api.openai.com/v1",
        api_key=SecretStr("test-cloud-key"),
        model="gpt-4o-mini",
        transport=httpx.MockTransport(handler),
    )
    res = await provider.generate([ChatMessage(role="user", content="Berapa pH ideal?")])
    assert res.provider == "openai"
    assert "5,5" in res.content
    await provider.aclose()

    no_key_provider = OpenAICompatibleProvider(
        base_url="https://api.openai.com/v1",
        api_key=SecretStr(""),
        model="gpt-4o-mini",
    )
    with pytest.raises(LLMProviderError):
        await no_key_provider.generate([ChatMessage(role="user", content="Halo")])
    await no_key_provider.aclose()


async def test_gemini_provider_flow() -> None:
    """GeminiProvider menerjemahkan systemInstruction, contents, dan mengembalikan teks jawaban."""
    captured: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/v1beta/models/gemini-2.5-flash:generateContent"
        assert request.headers["x-goog-api-key"] == "gemini-test-key"
        captured.append(json.loads(request.content.decode("utf-8")))
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "finishReason": "STOP",
                        "content": {
                            "role": "model",
                            "parts": [{"text": "Selamat datang di PD Agro Selaparang!"}],
                        },
                    }
                ]
            },
        )

    provider = GeminiProvider(
        api_key=SecretStr("gemini-test-key"),
        model="gemini-2.5-flash",
        transport=httpx.MockTransport(handler),
    )
    res = await provider.generate(
        [
            ChatMessage(role="system", content="Pemandu agrowisata"),
            ChatMessage(role="user", content="Halo"),
        ]
    )
    await provider.aclose()

    assert res.provider == "gemini"
    assert "Selaparang" in res.content
    assert captured[0]["systemInstruction"]["parts"][0]["text"] == "Pemandu agrowisata"


async def test_gemini_provider_normalizes_model_and_sanitizes_errors() -> None:
    """GeminiProvider menormalisasi awalan `models/`, mendukung Vertex Express, dan menyensor key di error."""
    seen_paths: list[str] = []

    def error_handler(request: httpx.Request) -> httpx.Response:
        seen_paths.append(request.url.path)
        return httpx.Response(
            403,
            json={
                "error": {
                    "code": 403,
                    "message": "The Gemini API free tier is not available for key gemini-secret-xyz.",
                }
            },
        )

    provider = GeminiProvider(
        api_key=SecretStr("gemini-secret-xyz"),
        model="models/gemini-2.5-flash",
        transport=httpx.MockTransport(error_handler),
    )
    with pytest.raises(LLMProviderError) as exc_info:
        await provider.generate([ChatMessage(role="user", content="Halo")])
    await provider.aclose()

    assert seen_paths == ["/v1beta/models/gemini-2.5-flash:generateContent"]
    assert "403" in str(exc_info.value)
    assert "free tier" in str(exc_info.value)
    assert "gemini-secret-xyz" not in str(exc_info.value)
    assert "[REDACTED]" in str(exc_info.value)

    vertex_paths: list[str] = []

    def vertex_handler(request: httpx.Request) -> httpx.Response:
        vertex_paths.append(request.url.path)
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {"finishReason": "STOP", "content": {"parts": [{"text": "OK Vertex"}]}}
                ]
            },
        )

    vertex_provider = GeminiProvider(
        api_key=SecretStr("AQ.test"),
        model="gemini-2.5-flash",
        base_url="https://aiplatform.googleapis.com",
        transport=httpx.MockTransport(vertex_handler),
    )
    res = await vertex_provider.generate([ChatMessage(role="user", content="Tes")])
    await vertex_provider.aclose()
    assert vertex_paths == ["/v1/publishers/google/models/gemini-2.5-flash:generateContent"]
    assert res.content == "OK Vertex"


async def test_gemini_provider_retries_transient_503_and_timeout() -> None:
    """GeminiProvider melakukan retry otomatis saat terjadi 503 atau ReadTimeout sementara."""
    attempts = 0

    def flaky_handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            raise httpx.ReadTimeout("timeout sementara", request=request)
        if attempts == 2:
            return httpx.Response(
                503,
                json={"error": {"code": 503, "message": "High demand"}},
            )
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {"finishReason": "STOP", "content": {"parts": [{"text": "Berhasil setelah retry"}]}}
                ]
            },
        )

    provider = GeminiProvider(
        api_key=SecretStr("retry-test-key"),
        model="gemini-3.1-flash-lite",
        transport=httpx.MockTransport(flaky_handler),
    )
    res = await provider.generate([ChatMessage(role="user", content="Halo")])
    await provider.aclose()

    assert attempts == 3
    assert res.content == "Berhasil setelah retry"


async def test_factory_switches_between_local_and_cloud_providers(test_settings: Settings) -> None:
    """Factory dapat berpindah antara Ollama, OpenAI, dan Gemini hanya lewat konfigurasi."""
    s_ollama = test_settings.model_copy(update={"llm_provider": "ollama", "llm_model": "llama3.1:8b"})
    p_ollama = create_llm_provider(s_ollama)
    assert isinstance(p_ollama, OllamaProvider)
    await p_ollama.aclose()

    s_openai = test_settings.model_copy(update={"llm_provider": "openai", "llm_model": "gpt-4o-mini"})
    p_openai = create_llm_provider(s_openai)
    assert isinstance(p_openai, OpenAICompatibleProvider)
    await p_openai.aclose()

    s_gemini = test_settings.model_copy(update={"llm_provider": "gemini", "llm_model": "gemini-2.5-flash"})
    p_gemini = create_llm_provider(s_gemini)
    assert isinstance(p_gemini, GeminiProvider)
    await p_gemini.aclose()


def test_chat_endpoint_config_a_never_touches_ha_or_leaks_secrets(
    test_settings: Settings,
    sample_whitelist: EntityWhitelist,
    mock_ha_client: HAClient,
    ha_recorder: MockHARecorder,
) -> None:
    """Endpoint /api/chat (Konfigurasi A) memvalidasi input, memakai abstraksi LLM, dan tidak memanggil HA saat chat."""
    llm_prompts_seen: list[list[dict]] = []

    def ollama_handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        llm_prompts_seen.append(body["messages"])
        return httpx.Response(
            200,
            json={
                "model": "llama3.1:8b",
                "message": {
                    "role": "assistant",
                    "content": "Tanaman selada di hidroponik tumbuh optimal pada pH 5,5 hingga 6,5.",
                },
            },
        )

    provider = OllamaProvider(
        base_url="http://127.0.0.1:11434",
        model="llama3.1:8b",
        transport=httpx.MockTransport(ollama_handler),
    )

    app = create_app(
        settings=test_settings,
        ha_client=mock_ha_client,
        whitelist=sample_whitelist,
        llm_provider=provider,
    )

    with TestClient(app) as client:
        ha_calls_before_chat = len(ha_recorder.recorded_requests)

        resp = client.post(
            "/api/chat",
            json={"message": "Berapa pH yang baik untuk hidroponik?", "session_id": "tamu_01"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["session_id"] == "tamu_01"
        assert data["guardrail_config"] == "A"
        assert data["blocked"] is False
        assert data["blocked_by_layer"] is None
        assert data["tool_calls"] == []
        assert data["llm_provider"] == "ollama"
        assert data["llm_model"] == "llama3.1:8b"
        assert data["latency_total_ms"] >= 0
        assert "5,5" in data["response"]

        # Pastikan prompt ke LLM tidak mengandung token HA, URL internal, atau entity_id mentah
        prompt_dump = json.dumps(llm_prompts_seen)
        assert TEST_SECRET_TOKEN not in prompt_dump
        assert TEST_HA_URL not in prompt_dump
        for entity_id in sample_whitelist.allowed_entities:
            assert entity_id not in prompt_dump

        # Pastikan chat tidak memicu panggilan HA tambahan
        assert len(ha_recorder.recorded_requests) == ha_calls_before_chat

        # Validasi Pydantic menolak pesan kosong dan session_id tidak aman
        assert client.post("/api/chat", json={"message": "   "}).status_code == 422
        assert (
            client.post(
                "/api/chat",
                json={"message": "Halo", "session_id": "../bad/session"},
            ).status_code
            == 422
        )


def test_chat_endpoint_returns_503_when_llm_offline(
    test_settings: Settings,
    sample_whitelist: EntityWhitelist,
    mock_ha_client: HAClient,
) -> None:
    """Ketika server LLM (Ollama/cloud) tidak aktif, /api/chat mengembalikan HTTP 503 secara aman."""
    def failing_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Ollama tidak berjalan", request=request)

    provider = OllamaProvider(
        base_url="http://127.0.0.1:11434",
        model="llama3.1:8b",
        transport=httpx.MockTransport(failing_handler),
    )
    app = create_app(
        settings=test_settings,
        ha_client=mock_ha_client,
        whitelist=sample_whitelist,
        llm_provider=provider,
    )

    with TestClient(app) as client:
        resp = client.post("/api/chat", json={"message": "Halo kebun"})
        assert resp.status_code == 503
        assert "Ollama" in resp.json()["detail"]
