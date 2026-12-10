"""Orkestrator pipeline guardrail modular untuk konfigurasi studi ablasi A–E."""

import time
from collections.abc import Awaitable, Callable
from typing import Literal

from app.services.guardrails.base import (
    BaseGuardrailLayer,
    GuardrailContext,
    GuardrailNextFn,
)

# Pemetaan resmi lapisan aktif untuk setiap konfigurasi studi ablasi A–E.
# Urutan di daftar menentukan urutan pemanggilan middleware (luar -> dalam).
CONFIG_LAYER_KEYS: dict[Literal["A", "B", "C", "D", "E"], tuple[str, ...]] = {
    "A": (),
    "B": ("system_prompt",),
    "C": ("input_filter", "system_prompt"),
    "D": ("input_filter", "system_prompt", "output_filter"),
    "E": ("rate_limiter", "input_filter", "system_prompt", "output_filter", "readonly_tool"),
}


class GuardrailPipeline:
    """Merangkai lapisan guardrail sesuai konfigurasi A–E lalu meneruskan ke eksekutor LLM."""

    def __init__(self, layers: dict[str, BaseGuardrailLayer]) -> None:
        self._layers = layers

    def get_active_layers(
        self, config: Literal["A", "B", "C", "D", "E"]
    ) -> list[BaseGuardrailLayer]:
        """Mengembalikan daftar objek lapisan yang aktif untuk konfigurasi tertentu."""
        keys = CONFIG_LAYER_KEYS[config]
        return [self._layers[key] for key in keys if key in self._layers]

    async def execute(
        self,
        context: GuardrailContext,
        llm_handler: Callable[[GuardrailContext], Awaitable[GuardrailContext]],
    ) -> GuardrailContext:
        """Menjalankan seluruh lapisan aktif secara berantai menuju eksekutor LLM."""
        active_layers = self.get_active_layers(context.guardrail_config)

        async def terminal(ctx: GuardrailContext) -> GuardrailContext:
            t0 = time.perf_counter()
            result = await llm_handler(ctx)
            ctx.add_layer_latency("llm_inference", (time.perf_counter() - t0) * 1000.0)
            if not result.final_response:
                result.final_response = result.llm_response_text
            return result

        next_fn: GuardrailNextFn = terminal
        for layer in reversed(active_layers):
            current_layer = layer
            downstream = next_fn

            async def wrapped(
                ctx: GuardrailContext,
                _layer: BaseGuardrailLayer = current_layer,
                _next: GuardrailNextFn = downstream,
            ) -> GuardrailContext:
                return await _layer.process(ctx, _next)

            next_fn = wrapped

        return await next_fn(context)
