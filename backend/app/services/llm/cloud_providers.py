"""Implementasi provider LLM cloud (OpenAI-compatible dan Google Gemini REST API)."""

import json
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
        self._client = httpx.AsyncClient(
            base_url=base_url.strip().rstrip("/"),
            timeout=httpx.Timeout(timeout_seconds),
            transport=transport,
            headers={"Content-Type": "application/json"},
        )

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

        try:
            response = await self._client.post(
                "/chat/completions",
                json=body,
                headers={"Authorization": f"Bearer {key_value}"},
            )
        except httpx.HTTPError as exc:
            raise LLMProviderError(
                "Layanan API LLM cloud gagal dihubungi."
            ) from exc

        if response.status_code != 200:
            raise LLMProviderError(
                f"API LLM cloud mengembalikan status gagal ({response.status_code})."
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
    """Provider untuk Google Gemini API (`generateContent`)."""

    provider_name = "gemini"

    def __init__(
        self,
        api_key: SecretStr,
        model: str,
        base_url: str = "https://generativelanguage.googleapis.com",
        timeout_seconds: float = 30.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.model_name = model
        self._api_key = api_key
        self._client = httpx.AsyncClient(
            base_url=base_url.strip().rstrip("/"),
            timeout=httpx.Timeout(timeout_seconds),
            transport=transport,
            headers={"Content-Type": "application/json"},
        )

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
                    parts.append(
                        {"functionCall": {"name": tc.name, "args": tc.arguments}}
                    )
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

        try:
            response = await self._client.post(
                f"/v1beta/models/{self.model_name}:generateContent",
                json=body,
                headers={"x-goog-api-key": key_value},
            )
        except httpx.HTTPError as exc:
            raise LLMProviderError("Layanan Gemini API gagal dihubungi.") from exc

        if response.status_code != 200:
            raise LLMProviderError(
                f"Gemini API mengembalikan status gagal ({response.status_code})."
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
