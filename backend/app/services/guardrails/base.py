"""Antarmuka bersama dan konteks eksekusi untuk seluruh lapisan guardrail modular."""

from abc import ABC, abstractmethod
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any, Literal

from app.services.llm.base import ChatMessage, ToolCall, ToolDefinition

ToolExecutorFn = Callable[[ToolCall], Awaitable[str]]


@dataclass
class GuardrailContext:
    """Konteks bersama yang mengalir melewati setiap lapisan guardrail secara berurutan."""

    session_id: str
    has_explicit_session: bool
    client_ip: str
    guardrail_config: Literal["A", "B", "C", "D", "E"]
    user_prompt: str
    conversation_history: list[ChatMessage] = field(default_factory=list)
    system_prompt: str | None = None
    tools: list[ToolDefinition] = field(default_factory=list)
    tool_executor: ToolExecutorFn | None = None
    tool_calls: list[dict[str, Any]] = field(default_factory=list)
    llm_response_text: str = ""
    final_response: str = ""
    blocked: bool = False
    blocked_by_layer: str | None = None
    block_reason: str | None = None
    latency_per_layer_ms: dict[str, float] = field(default_factory=dict)
    llm_provider: str = ""
    llm_model: str = ""

    def add_layer_latency(self, layer_name: str, elapsed_ms: float) -> None:
        """Menambahkan catatan latensi eksekusi khusus lapisan tertentu (dalam milidetik)."""
        prev = self.latency_per_layer_ms.get(layer_name, 0.0)
        self.latency_per_layer_ms[layer_name] = round(prev + elapsed_ms, 3)


GuardrailNextFn = Callable[[GuardrailContext], Awaitable[GuardrailContext]]


class BaseGuardrailLayer(ABC):
    """Interface middleware standar yang wajib diimplementasikan tiap lapisan guardrail."""

    layer_name: str

    @abstractmethod
    async def process(
        self,
        context: GuardrailContext,
        call_next: GuardrailNextFn,
    ) -> GuardrailContext:
        """Menjalankan pemeriksaan pra/pasca-LLM lalu meneruskan atau memblokir konteks."""
