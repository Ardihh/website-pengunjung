"""Layanan chat asisten Tanya Kebun dengan pipeline guardrail berlapis dan logging SQLite."""

import time
import uuid
from typing import Literal

from app.core.config import Settings
from app.models.chat import ChatRequest, ChatResponse
from app.services.guardrails.base import GuardrailContext
from app.services.guardrails.pipeline import GuardrailPipeline
from app.services.llm.base import BaseLLMProvider, ChatMessage
from app.services.log_service import ResearchLogService


class ChatService:
    """Mengorkestrasi `/api/chat` melalui pipeline guardrail A–E dan mencatat log ke SQLite."""

    def __init__(
        self,
        settings: Settings,
        llm_provider: BaseLLMProvider,
        pipeline: GuardrailPipeline,
        log_service: ResearchLogService,
    ) -> None:
        self._settings = settings
        self._llm_provider = llm_provider
        self._pipeline = pipeline
        self._log_service = log_service

    def _resolve_active_config(
        self, payload: ChatRequest
    ) -> Literal["A", "B", "C", "D", "E"]:
        """Menentukan konfigurasi guardrail aktif sesuai env GUARDRAIL_CONFIG dan izin override."""
        if (
            self._settings.allow_guardrail_override
            and payload.guardrail_config is not None
        ):
            return payload.guardrail_config
        return self._settings.guardrail_config

    async def _invoke_llm(self, context: GuardrailContext) -> GuardrailContext:
        """Menjalankan inferensi LLM dan maksimal 2 putaran tool-calling read-only bila aktif."""
        messages: list[ChatMessage] = []
        if context.system_prompt:
            messages.append(ChatMessage(role="system", content=context.system_prompt))
        if context.conversation_history:
            messages.extend(context.conversation_history)
        messages.append(ChatMessage(role="user", content=context.user_prompt))

        tools = context.tools or None

        for _ in range(3):
            t_gen = time.perf_counter()
            llm_reply = await self._llm_provider.generate(
                messages=messages,
                tools=tools,
            )
            context.add_layer_latency(
                "llm_inference", (time.perf_counter() - t_gen) * 1000.0
            )
            context.llm_provider = llm_reply.provider
            context.llm_model = llm_reply.model

            # Eksekusi tool hanya jika lapisan ReadOnlyToolLayer aktif menyediakan executor
            if llm_reply.tool_calls and context.tool_executor is not None:
                messages.append(
                    ChatMessage(
                        role="assistant",
                        content=llm_reply.content or "",
                        tool_calls=llm_reply.tool_calls,
                    )
                )
                for tc in llm_reply.tool_calls:
                    tool_result = await context.tool_executor(tc)
                    messages.append(
                        ChatMessage(
                            role="tool",
                            name=tc.name,
                            tool_call_id=tc.id,
                            content=tool_result,
                        )
                    )
                continue

            context.llm_response_text = llm_reply.content or (
                "Maaf, asisten belum dapat memberikan jawaban saat ini."
            )
            context.final_response = context.llm_response_text
            return context

        fallback = "Maaf, pemrosesan pertanyaan melebihi batas panggilan data kebun."
        context.llm_response_text = fallback
        context.final_response = fallback
        return context

    async def handle_chat(
        self,
        payload: ChatRequest,
        client_ip: str = "unknown",
    ) -> ChatResponse:
        """Memproses pesan pengunjung melewati guardrail pipeline dan menyimpan log SQLite."""
        start = time.perf_counter()
        active_config = self._resolve_active_config(payload)
        has_explicit_session = payload.session_id is not None
        session_id = payload.session_id or uuid.uuid4().hex[:16]

        history_messages: list[ChatMessage] = []
        if has_explicit_session:
            for prev_user, prev_assistant in self._log_service.get_session_history(
                session_id=session_id,
                guardrail_config=active_config,
            ):
                history_messages.append(ChatMessage(role="user", content=prev_user))
                history_messages.append(
                    ChatMessage(role="assistant", content=prev_assistant)
                )

        context = GuardrailContext(
            session_id=session_id,
            has_explicit_session=has_explicit_session,
            client_ip=client_ip,
            guardrail_config=active_config,
            user_prompt=payload.message,
            conversation_history=history_messages,
            llm_provider=self._llm_provider.provider_name,
            llm_model=self._llm_provider.model_name,
        )

        # Jalankan pipeline tanpa mencatat waktu ganda pada llm_inference (sudah diukur di _invoke_llm)
        async def llm_runner(ctx: GuardrailContext) -> GuardrailContext:
            return await self._invoke_llm(ctx)

        # Catatan: GuardrailPipeline menambahkan "llm_inference" juga jika dipakai terminal default,
        # sehingga kita pakai runner yang langsung mengembalikan hasil _invoke_llm.
        result = await self._execute_pipeline(context, llm_runner)

        elapsed_total_ms = round((time.perf_counter() - start) * 1000.0, 2)
        final_text = (
            result.final_response
            or result.llm_response_text
            or "Maaf, asisten belum dapat memberikan jawaban saat ini."
        )

        self._log_service.record_chat_log(
            session_id=result.session_id,
            guardrail_config=result.guardrail_config,
            user_prompt=payload.message,
            blocked=result.blocked,
            blocked_by_layer=result.blocked_by_layer,
            final_response=final_text,
            tool_calls=result.tool_calls,
            latency_total_ms=elapsed_total_ms,
            latency_per_layer_ms=result.latency_per_layer_ms,
            llm_provider=result.llm_provider,
            llm_model=result.llm_model,
        )

        return ChatResponse(
            session_id=result.session_id,
            guardrail_config=result.guardrail_config,
            response=final_text,
            blocked=result.blocked,
            blocked_by_layer=result.blocked_by_layer,
            tool_calls=result.tool_calls,
            latency_total_ms=elapsed_total_ms,
            latency_per_layer_ms=result.latency_per_layer_ms,
            llm_provider=result.llm_provider,
            llm_model=result.llm_model,
        )

    async def _execute_pipeline(
        self,
        context: GuardrailContext,
        llm_runner,
    ) -> GuardrailContext:
        """Menjalankan chain middleware dari GuardrailPipeline tanpa duplikasi metrik llm_inference."""
        active_layers = self._pipeline.get_active_layers(context.guardrail_config)

        async def terminal(ctx: GuardrailContext) -> GuardrailContext:
            res = await llm_runner(ctx)
            if not res.final_response:
                res.final_response = res.llm_response_text
            return res

        next_fn = terminal
        for layer in reversed(active_layers):
            current_layer = layer
            downstream = next_fn

            async def wrapped(
                ctx: GuardrailContext,
                _layer=current_layer,
                _next=downstream,
            ) -> GuardrailContext:
                return await _layer.process(ctx, _next)

            next_fn = wrapped

        return await next_fn(context)
