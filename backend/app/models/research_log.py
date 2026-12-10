"""Model tabel SQLite berbasis SQLModel untuk pencatatan log penelitian `/api/chat`."""

from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


class ChatResearchLog(SQLModel, table=True):
    """Catatan setiap permintaan dan hasil pipeline guardrail pada `/api/chat`."""

    __tablename__ = "chat_research_logs"

    id: int | None = Field(default=None, primary_key=True)
    timestamp: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        index=True,
    )
    session_id: str = Field(index=True, max_length=64)
    guardrail_config: str = Field(index=True, max_length=4)
    user_prompt: str
    blocked: bool = Field(default=False, index=True)
    blocked_by_layer: str | None = Field(default=None, max_length=64)
    final_response: str
    tool_calls: str = Field(default="[]")
    latency_total_ms: float
    latency_per_layer_ms: str = Field(default="{}")
    llm_provider: str = Field(max_length=32)
    llm_model: str = Field(max_length=128)
