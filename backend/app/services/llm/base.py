"""Antarmuka dasar abstraksi provider LLM dan model pesan/tool terpadu."""

from abc import ABC, abstractmethod
from typing import Any, Literal

from pydantic import BaseModel, Field


class ToolDefinition(BaseModel):
    """Definisi deklaratif tool read-only yang dapat dipanggil LLM (Fase 5)."""

    name: str
    description: str
    parameters: dict[str, Any]


class ToolCall(BaseModel):
    """Representasi satu pemanggilan tool oleh LLM."""

    id: str
    name: str
    arguments: dict[str, Any] = Field(default_factory=dict)
    thought_signature: str | None = None


class ChatMessage(BaseModel):
    """Pesan percakapan terpadu lintas provider LLM."""

    role: Literal["system", "user", "assistant", "tool"]
    content: str
    name: str | None = None
    tool_call_id: str | None = None
    tool_calls: list[ToolCall] = Field(default_factory=list)


class LLMResponse(BaseModel):
    """Respons terpadu dari provider LLM."""

    content: str
    tool_calls: list[ToolCall] = Field(default_factory=list)
    provider: str
    model: str
    finish_reason: str | None = None


class BaseLLMProvider(ABC):
    """Kelas abstrak untuk seluruh provider LLM (Ollama lokal maupun API cloud)."""

    provider_name: str
    model_name: str

    @abstractmethod
    async def generate(
        self,
        messages: list[ChatMessage],
        tools: list[ToolDefinition] | None = None,
        temperature: float = 0.3,
    ) -> LLMResponse:
        """Menghasilkan jawaban LLM dari daftar pesan dan daftar tool opsional."""

    @abstractmethod
    async def aclose(self) -> None:
        """Menutup resource klien HTTP provider."""
