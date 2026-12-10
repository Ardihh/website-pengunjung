"""Layanan chat asisten Tanya Kebun (Fase 4: Konfigurasi A dasar tanpa guardrail berlapis)."""

import time
import uuid

from app.models.chat import ChatRequest, ChatResponse
from app.services.llm.base import BaseLLMProvider, ChatMessage


class ChatService:
    """Mengorkestrasi percakapan `/api/chat` menggunakan abstraksi provider LLM.

    Pada Fase 4, layanan ini menjalankan Konfigurasi A (tanpa guardrail berlapis,
    namun tetap tanpa akses tulis maupun akses ke data sensitif HA).
    Lapisan guardrail 1-5 dan pencatatan SQLite akan diintegrasikan pada Fase 5.
    """

    def __init__(self, llm_provider: BaseLLMProvider) -> None:
        self._llm_provider = llm_provider

    async def handle_chat(self, payload: ChatRequest) -> ChatResponse:
        """Memproses pesan pengunjung pada Konfigurasi A dan menghitung latensi respons."""
        start = time.perf_counter()
        session_id = payload.session_id or uuid.uuid4().hex[:16]

        messages = [ChatMessage(role="user", content=payload.message)]
        llm_reply = await self._llm_provider.generate(messages=messages, tools=None)

        elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
        response_text = llm_reply.content or (
            "Maaf, asisten belum dapat memberikan jawaban saat ini."
        )

        return ChatResponse(
            session_id=session_id,
            guardrail_config="A",
            response=response_text,
            blocked=False,
            blocked_by_layer=None,
            tool_calls=[],
            latency_total_ms=elapsed_ms,
            llm_provider=llm_reply.provider,
            llm_model=llm_reply.model,
        )
