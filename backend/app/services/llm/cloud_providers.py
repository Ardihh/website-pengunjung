"""Implementasi provider LLM cloud (OpenAI-compatible dan Google Gemini REST API)."""

import asyncio
import json
import logging
import uuid
from typing import Any

import httpx
from pydantic import SecretStr

from app.core.exceptions import LLMProviderError
from app.services.llm.base import (
    BaseLLMProvider,
    ChatMessage,
    LLMResponse,
    ToolCall,
    ToolDefinition,
)

logger = logging.getLogger(__name__)

_RETRYABLE_STATUS_CODES = frozenset({429, 500, 502, 503, 504})


def _safe_json_loads(raw: Any) -> dict[str, Any]:
    if isinstance(raw, dict):
        return raw
    if isinstance(raw, str) and raw.strip():
        try:
            parsed = json.loads(raw)
            return parsed if isinstance(parsed, dict) else {}
        except json.JSONDecodeError:
            return {}
    return {}


def _extract_sanitized_error(response: httpx.Response, secret_key: str) -> str:
    """Mengambil pesan error ringkas dari API cloud tanpa membocorkan API key."""
    detail = ""
    try:
        payload = response.json()
        if isinstance(payload, dict):
            err = payload.get("error")
            if isinstance(err, dict) and isinstance(err.get("message"), str):
                detail = err["message"].strip()
            elif isinstance(payload.get("message"), str):
                detail = payload["message"].strip()
    except ValueError:
        detail = ""

    if secret_key and detail and secret_key in detail:
        detail = detail.replace(secret_key, "[REDACTED]")
    if len(detail) > 280:
        detail = detail[:277] + "..."
    return detail


def _build_cloud_http_client(
    base_url: str,
    timeout_seconds: float,
    transport: httpx.AsyncBaseTransport | None,
) -> httpx.AsyncClient:
    """Membuat AsyncClient dengan konfigurasi timeout dan keep-alive yang stabil."""
    return httpx.AsyncClient(
        base_url=base_url.strip().rstrip("/"),
        timeout=httpx.Timeout(
            timeout=timeout_seconds,
            connect=min(10.0, timeout_seconds),
        ),
        limits=httpx.Limits(max_keepalive_connections=5, keepalive_expiry=10.0),
        transport=transport,
        headers={"Content-Type": "application/json"},
    )


async def _post_with_retry(
    client: httpx.AsyncClient,
    path: str,
    json_body: dict[str, Any],
    headers: dict[str, str],
    secret_key: str,
    provider_label: str,
    timeout_seconds: float,
    max_retries: int = 2,
    retry_base_delay: float = 0.4,
) -> httpx.Response:
    """Mengirim POST ke API cloud dengan retry otomatis untuk gangguan sementara (503/timeout/koneksi)."""
    last_exc: httpx.HTTPError | None = None

    for attempt in range(max_retries + 1):
        try:
            response = await client.post(path, json=json_body, headers=headers)
        except httpx.HTTPError as exc:
            last_exc = exc
            logger.warning(
                "%s percobaan %d/%d gagal (%s)",
                provider_label,
                attempt + 1,
                max_retries + 1,
                type(exc).__name__,
            )
            if attempt < max_retries:
                await asyncio.sleep(retry_base_delay * (2**attempt))
                continue

            if isinstance(exc, httpx.TimeoutException):
                raise LLMProviderError(
                    f"Layanan {provider_label} melebihi batas waktu tunggu ({int(timeout_seconds)} detik). Silakan coba lagi."
                ) from exc
            raise LLMProviderError(
                f"Layanan {provider_label} gagal dihubungi ({type(exc).__name__}). Periksa koneksi internet atau coba beberapa saat lagi."
            ) from exc

        if response.status_code == 200:
            return response

        upstream_detail = _extract_sanitized_error(response, secret_key)
        logger.warning(
            "%s gagal (status=%s, percobaan=%d/%d): %s",
            provider_label,
            response.status_code,
            attempt + 1,
            max_retries + 1,
            upstream_detail or "tanpa pesan detail",
        )
        if response.status_code in _RETRYABLE_STATUS_CODES and attempt < max_retries:
            await asyncio.sleep(retry_base_delay * (2**attempt))
            continue

        msg = f"{provider_label} mengembalikan status gagal ({response.status_code})."
        if upstream_detail:
            msg = f"{msg} {upstream_detail}"
        raise LLMProviderError(msg)

    raise LLMProviderError(
        f"Layanan {provider_label} gagal dihubungi ({type(last_exc).__name__ if last_exc else 'Unknown'})."
    )


class OpenAICompatibleProvider(BaseLLMProvider):
    """Provider untuk API cloud berstandar OpenAI Chat Completions (OpenAI, Groq, OpenRouter, dll.)."""

    provider_name = "openai"

    def __init__(
        self,
        base_url: str,
        api_key: SecretStr,
        model: str,
        timeout_seconds: float = 30.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.model_name = model
        self._api_key = api_key
        self._timeout_seconds = timeout_seconds
        self._client = _build_cloud_http_client(base_url, timeout_seconds, transport)

    @staticmethod
    def _serialize_message(msg: ChatMessage) -> dict[str, Any]:
        payload: dict[str, Any] = {"role": msg.role, "content": msg.content}
        if msg.role == "tool" and msg.tool_call_id:
            payload["tool_call_id"] = msg.tool_call_id
        if msg.tool_calls:
            payload["tool_calls"] = [
                {
                    "id": tc.id,
                    "type": "function",
                    "function": {
                        "name": tc.name,
                        "arguments": json.dumps(tc.arguments),
                    },
                }
                for tc in msg.tool_calls
            ]
        return payload

    async def generate(
        self,
        messages: list[ChatMessage],
        tools: list[ToolDefinition] | None = None,
        temperature: float = 0.3,
    ) -> LLMResponse:
        key_value = self._api_key.get_secret_value().strip()
        if not key_value:
            raise LLMProviderError(
                "API key LLM cloud (CLOUD_LLM_API_KEY) belum dikonfigurasi pada file .env."
            )

        body: dict[str, Any] = {
            "model": self.model_name,
            "messages": [self._serialize_message(m) for m in messages],
            "temperature": temperature,
        }
        if tools:
            body["tools"] = [
                {
                    "type": "function",
                    "function": {
                        "name": tool.name,
                        "description": tool.description,
                        "parameters": tool.parameters,
                    },
                }
                for tool in tools
            ]

        response = await _post_with_retry(
            client=self._client,
            path="/chat/completions",
            json_body=body,
            headers={"Authorization": f"Bearer {key_value}"},
            secret_key=key_value,
            provider_label="API LLM cloud",
            timeout_seconds=self._timeout_seconds,
        )

        data = response.json()
        choices = data.get("choices") if isinstance(data, dict) else None
        if not isinstance(choices, list) or not choices:
            raise LLMProviderError("Respons API LLM cloud tidak memiliki pilihan jawaban.")

        first = choices[0]
        message = first.get("message") or {}
        tool_calls: list[ToolCall] = []
        for idx, item in enumerate(message.get("tool_calls") or []):
            if not isinstance(item, dict):
                continue
            fn = item.get("function") or {}
            fn_name = fn.get("name")
            if isinstance(fn_name, str) and fn_name:
                tool_calls.append(
                    ToolCall(
                        id=str(item.get("id") or f"call_{idx}_{uuid.uuid4().hex[:8]}"),
                        name=fn_name,
                        arguments=_safe_json_loads(fn.get("arguments")),
                    )
                )

        return LLMResponse(
            content=str(message.get("content") or "").strip(),
            tool_calls=tool_calls,
            provider=self.provider_name,
            model=self.model_name,
            finish_reason=first.get("finish_reason"),
        )

    async def aclose(self) -> None:
        await self._client.aclose()


class GeminiProvider(BaseLLMProvider):
    """Provider untuk Google Gemini API (`generateContent`) dan Vertex Express Mode."""

    provider_name = "gemini"

    def __init__(
        self,
        api_key: SecretStr,
        model: str,
        base_url: str = "https://generativelanguage.googleapis.com",
        timeout_seconds: float = 30.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        # Normalisasi jika user menulis `models/gemini-...` di .env
        self.model_name = model.strip().removeprefix("models/")
        self._api_key = api_key
        self._base_url = base_url.strip().rstrip("/")
        self._timeout_seconds = timeout_seconds
        self._client = _build_cloud_http_client(
            self._base_url, timeout_seconds, transport
        )

    def _build_generate_path(self) -> str:
        """Menentukan path endpoint sesuai host Gemini Developer API atau Vertex Express."""
        if "aiplatform.googleapis.com" in self._base_url:
            return f"/v1/publishers/google/models/{self.model_name}:generateContent"
        return f"/v1beta/models/{self.model_name}:generateContent"

    async def generate(
        self,
        messages: list[ChatMessage],
        tools: list[ToolDefinition] | None = None,
        temperature: float = 0.3,
    ) -> LLMResponse:
        key_value = self._api_key.get_secret_value().strip()
        if not key_value:
            raise LLMProviderError(
                "API key Gemini (CLOUD_LLM_API_KEY) belum dikonfigurasi pada file .env."
            )

        system_texts: list[str] = []
        contents: list[dict[str, Any]] = []

        for msg in messages:
            if msg.role == "system":
                if msg.content:
                    system_texts.append(msg.content)
            elif msg.role == "user":
                contents.append({"role": "user", "parts": [{"text": msg.content}]})
            elif msg.role == "assistant":
                parts: list[dict[str, Any]] = []
                if msg.content:
                    parts.append({"text": msg.content})
                for tc in msg.tool_calls:
                    fc_part: dict[str, Any] = {
                        "functionCall": {"name": tc.name, "args": tc.arguments}
                    }
                    if tc.thought_signature:
                        fc_part["thoughtSignature"] = tc.thought_signature
                    parts.append(fc_part)
                if parts:
                    contents.append({"role": "model", "parts": parts})
            elif msg.role == "tool":
                contents.append(
                    {
                        "role": "user",
                        "parts": [
                            {
                                "functionResponse": {
                                    "name": msg.name or "tool",
                                    "response": {"result": msg.content},
                                }
                            }
                        ],
                    }
                )

        body: dict[str, Any] = {
            "contents": contents,
            "generationConfig": {"temperature": temperature},
        }
        if system_texts:
            body["systemInstruction"] = {
                "parts": [{"text": "\n\n".join(system_texts)}]
            }
        if tools:
            body["tools"] = [
                {
                    "functionDeclarations": [
                        {
                            "name": tool.name,
                            "description": tool.description,
                            "parameters": tool.parameters,
                        }
                        for tool in tools
                    ]
                }
            ]

        response = await _post_with_retry(
            client=self._client,
            path=self._build_generate_path(),
            json_body=body,
            headers={"x-goog-api-key": key_value},
            secret_key=key_value,
            provider_label="Gemini API",
            timeout_seconds=self._timeout_seconds,
        )

        data = response.json()
        candidates = data.get("candidates") if isinstance(data, dict) else None
        if not isinstance(candidates, list) or not candidates:
            raise LLMProviderError("Respons Gemini API tidak memiliki kandidat jawaban.")

        first = candidates[0]
        parts = (first.get("content") or {}).get("parts") or []
        text_chunks: list[str] = []
        tool_calls: list[ToolCall] = []

        for idx, part in enumerate(parts):
            if not isinstance(part, dict):
                continue
            if "text" in part and isinstance(part["text"], str):
                text_chunks.append(part["text"])
            if "functionCall" in part and isinstance(part["functionCall"], dict):
                fc = part["functionCall"]
                fn_name = fc.get("name")
                if isinstance(fn_name, str) and fn_name:
                    tool_calls.append(
                        ToolCall(
                            id=f"gemini_call_{idx}_{uuid.uuid4().hex[:8]}",
                            name=fn_name,
                            arguments=_safe_json_loads(fc.get("args")),
                            thought_signature=part.get("thoughtSignature")
                            if isinstance(part.get("thoughtSignature"), str)
                            else None,
                        )
                    )

        return LLMResponse(
            content="\n".join(text_chunks).strip(),
            tool_calls=tool_calls,
            provider=self.provider_name,
            model=self.model_name,
            finish_reason=first.get("finishReason"),
        )

    async def aclose(self) -> None:
        await self._client.aclose()
