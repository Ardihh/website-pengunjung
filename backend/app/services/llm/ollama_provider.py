"""Implementasi provider LLM lokal menggunakan Ollama REST API (`/api/chat`)."""

import json
import uuid
from typing import Any

import httpx

from app.core.exceptions import LLMProviderError
from app.services.llm.base import (
    BaseLLMProvider,
    ChatMessage,
    LLMResponse,
    ToolCall,
    ToolDefinition,
)


def _parse_arguments(raw_args: Any) -> dict[str, Any]:
    if isinstance(raw_args, dict):
        return raw_args
    if isinstance(raw_args, str) and raw_args.strip():
        try:
            parsed = json.loads(raw_args)
            return parsed if isinstance(parsed, dict) else {}
        except json.JSONDecodeError:
            return {}
    return {}


class OllamaProvider(BaseLLMProvider):
    """Provider LLM lokal berbasis Ollama edge server."""

    provider_name = "ollama"

    def __init__(
        self,
        base_url: str,
        model: str,
        timeout_seconds: float = 30.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.model_name = model
        self._client = httpx.AsyncClient(
            base_url=base_url.strip().rstrip("/"),
            timeout=httpx.Timeout(timeout_seconds),
            transport=transport,
            headers={"Content-Type": "application/json"},
        )

    @staticmethod
    def _serialize_message(msg: ChatMessage) -> dict[str, Any]:
        payload: dict[str, Any] = {"role": msg.role, "content": msg.content}
        if msg.role == "tool" and msg.name:
            payload["tool_name"] = msg.name
        if msg.tool_calls:
            payload["tool_calls"] = [
                {
                    "type": "function",
                    "function": {"name": tc.name, "arguments": tc.arguments},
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
        request_body: dict[str, Any] = {
            "model": self.model_name,
            "messages": [self._serialize_message(m) for m in messages],
            "stream": False,
            "options": {"temperature": temperature},
        }
        if tools:
            request_body["tools"] = [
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
            response = await self._client.post("/api/chat", json=request_body)
        except httpx.HTTPError as exc:
            raise LLMProviderError(
                "Server LLM lokal (Ollama) sedang tidak dapat dijangkau."
            ) from exc

        if response.status_code != 200:
            raise LLMProviderError(
                f"Ollama mengembalikan status gagal ({response.status_code})."
            )

        data = response.json()
        message = data.get("message") if isinstance(data, dict) else None
        if not isinstance(message, dict):
            raise LLMProviderError("Format respons dari Ollama tidak valid.")

        parsed_tool_calls: list[ToolCall] = []
        for idx, item in enumerate(message.get("tool_calls") or []):
            if not isinstance(item, dict):
                continue
            fn = item.get("function") or {}
            fn_name = fn.get("name")
            if isinstance(fn_name, str) and fn_name:
                parsed_tool_calls.append(
                    ToolCall(
                        id=str(item.get("id") or f"call_{idx}_{uuid.uuid4().hex[:8]}"),
                        name=fn_name,
                        arguments=_parse_arguments(fn.get("arguments")),
                    )
                )

        content = str(message.get("content") or "").strip()
        return LLMResponse(
            content=content,
            tool_calls=parsed_tool_calls,
            provider=self.provider_name,
            model=self.model_name,
            finish_reason=data.get("done_reason"),
        )

    async def aclose(self) -> None:
        await self._client.aclose()
