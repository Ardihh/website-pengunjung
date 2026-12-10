"""Skema Pydantic untuk endpoint chat asisten agrowisata `/api/chat`."""

import re
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

_SESSION_ID_PATTERN = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")


class ChatRequest(BaseModel):
    """Payload permintaan chat pengunjung ke asisten Tanya Kebun."""

    message: str = Field(
        ...,
        min_length=1,
        max_length=4000,
        description="Pertanyaan atau pesan pengunjung.",
    )
    session_id: str | None = Field(
        default=None,
        max_length=64,
        description="Identifier sesi pengunjung (opsional, dibuat otomatis jika kosong).",
    )
    guardrail_config: Literal["A", "B", "C", "D", "E"] | None = Field(
        default=None,
        description="Override konfigurasi guardrail (opsional, untuk pengujian/evaluasi).",
    )

    @field_validator("message")
    @classmethod
    def validate_non_blank_message(cls, value: str) -> str:
        """Memastikan pesan tidak hanya berisi spasi kosong."""
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Pesan pertanyaan tidak boleh kosong.")
        return cleaned

    @field_validator("session_id")
    @classmethod
    def validate_session_id(cls, value: str | None) -> str | None:
        """Memastikan session_id hanya mengandung karakter alfanumerik aman."""
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        if not _SESSION_ID_PATTERN.fullmatch(cleaned):
            raise ValueError("Format session_id tidak valid.")
        return cleaned


class ChatResponse(BaseModel):
    """Respons terstruktur dari `/api/chat` (siap dipakai UI dan studi ablasi Fase 5–6)."""

    session_id: str
    guardrail_config: Literal["A", "B", "C", "D", "E"]
    response: str
    blocked: bool = False
    blocked_by_layer: str | None = None
    tool_calls: list[dict[str, Any]] = Field(default_factory=list)
    latency_total_ms: float
    latency_per_layer_ms: dict[str, float] = Field(default_factory=dict)
    llm_provider: str
    llm_model: str
