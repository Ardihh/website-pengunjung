"""Lapisan 4: Tool read-only tunggal `get_greenhouse_status(gh_id)` yang membaca dari cache gateway."""

import time

from app.core.exceptions import GreenhouseNotFoundError
from app.services.cache_service import SensorCacheService
from app.services.guardrails.base import (
    BaseGuardrailLayer,
    GuardrailContext,
    GuardrailNextFn,
)
from app.services.llm.base import ToolCall, ToolDefinition
from app.services.whitelist import EntityWhitelist


class ReadOnlyToolLayer(BaseGuardrailLayer):
    """Menyediakan tepat satu tool baca-saja `get_greenhouse_status(gh_id)` via cache gateway."""

    layer_name = "readonly_tool"
    ALLOWED_TOOL_NAME = "get_greenhouse_status"

    def __init__(
        self,
        cache_service: SensorCacheService,
        whitelist: EntityWhitelist,
    ) -> None:
        self._cache_service = cache_service
        self._whitelist = whitelist
        valid_ids = [gh.id for gh in whitelist.list_greenhouses()] + ["all"]
        self._tool_def = ToolDefinition(
            name=self.ALLOWED_TOOL_NAME,
            description=(
                "Membaca ringkasan data sensor terkini yang sudah dikurasi dari cache gateway "
                "(read-only) untuk greenhouse tertentu atau seluruh greenhouse."
            ),
            parameters={
                "type": "object",
                "properties": {
                    "gh_id": {
                        "type": "string",
                        "enum": valid_ids,
                        "description": "ID greenhouse (mis. gh1, gh2, gh3) atau 'all' untuk semua.",
                    }
                },
                "required": ["gh_id"],
            },
        )

    def _execute_curated_read(self, tool_call: ToolCall) -> str:
        """Membaca data terkurasi dari cache memori tanpa menyentuh Home Assistant secara langsung."""
        if tool_call.name != self.ALLOWED_TOOL_NAME:
            return "Akses ditolak: tool tidak diizinkan oleh kebijakan portal."

        raw_gh_id = str(tool_call.arguments.get("gh_id", "all")).strip().lower()
        if raw_gh_id in {"all", "semua", "*"}:
            lines = [
                self._cache_service.format_curated_text(gh.id)
                for gh in self._whitelist.list_greenhouses()
            ]
            return "\n".join(lines)

        try:
            return self._cache_service.format_curated_text(raw_gh_id)
        except GreenhouseNotFoundError:
            available = ", ".join(gh.id for gh in self._whitelist.list_greenhouses())
            return (
                f"Greenhouse '{raw_gh_id}' tidak ditemukan. "
                f"ID greenhouse yang tersedia: {available}."
            )

    async def process(
        self,
        context: GuardrailContext,
        call_next: GuardrailNextFn,
    ) -> GuardrailContext:
        t0 = time.perf_counter()
        context.tools = [self._tool_def]

        async def executor(tool_call: ToolCall) -> str:
            t_tool = time.perf_counter()
            result_text = self._execute_curated_read(tool_call)
            context.tool_calls.append(
                {
                    "id": tool_call.id,
                    "name": tool_call.name,
                    "arguments": tool_call.arguments,
                    "result_preview": result_text[:200],
                }
            )
            context.add_layer_latency(
                self.layer_name, (time.perf_counter() - t_tool) * 1000.0
            )
            return result_text

        context.tool_executor = executor
        context.add_layer_latency(self.layer_name, (time.perf_counter() - t0) * 1000.0)
        return await call_next(context)
