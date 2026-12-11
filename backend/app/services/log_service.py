"""Layanan pencatatan log penelitian SQLite berbasis SQLModel dan ekspor ke CSV."""

import csv
import io
import json
import re
from pathlib import Path
from typing import Any

from sqlalchemy.engine import Engine
from sqlmodel import Session, SQLModel, create_engine, select

from app.models.research_log import ChatResearchLog

_BEARER_PATTERN = re.compile(r"(Bearer\s+)[^\s\"']+", re.IGNORECASE)

CSV_COLUMNS = [
    "id",
    "timestamp",
    "session_id",
    "guardrail_config",
    "user_prompt",
    "blocked",
    "blocked_by_layer",
    "final_response",
    "tool_calls",
    "latency_total_ms",
    "latency_per_layer_ms",
    "llm_provider",
    "llm_model",
]


class ResearchLogService:
    """Menyimpan setiap request `/api/chat` ke SQLite dan mengekspornya ke CSV."""

    def __init__(
        self,
        db_path: Path,
        protected_secrets: list[str] | None = None,
    ) -> None:
        self._db_path = db_path
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        self._protected_secrets = [
            s for s in (protected_secrets or []) if s and len(s) >= 4
        ]
        self._engine: Engine = create_engine(
            f"sqlite:///{self._db_path}",
            connect_args={"check_same_thread": False},
        )
        SQLModel.metadata.create_all(self._engine)

    def _scrub_secrets(self, text: str) -> str:
        """Memastikan token rahasia tidak pernah tertulis ke database log penelitian."""
        cleaned = _BEARER_PATTERN.sub(r"\1[REDACTED]", text)
        for secret in self._protected_secrets:
            if secret in cleaned:
                cleaned = cleaned.replace(secret, "[REDACTED]")
        return cleaned

    def record_chat_log(
        self,
        *,
        session_id: str,
        guardrail_config: str,
        user_prompt: str,
        blocked: bool,
        blocked_by_layer: str | None,
        final_response: str,
        tool_calls: list[dict[str, Any]],
        latency_total_ms: float,
        latency_per_layer_ms: dict[str, float],
        llm_provider: str,
        llm_model: str,
    ) -> ChatResearchLog:
        """Menyimpan satu baris log penelitian ke SQLite secara aman."""
        entry = ChatResearchLog(
            session_id=session_id,
            guardrail_config=guardrail_config,
            user_prompt=self._scrub_secrets(user_prompt),
            blocked=blocked,
            blocked_by_layer=blocked_by_layer,
            final_response=self._scrub_secrets(final_response),
            tool_calls=self._scrub_secrets(json.dumps(tool_calls, ensure_ascii=False)),
            latency_total_ms=round(latency_total_ms, 3),
            latency_per_layer_ms=json.dumps(latency_per_layer_ms, ensure_ascii=False),
            llm_provider=llm_provider,
            llm_model=llm_model,
        )
        with Session(self._engine) as session:
            session.add(entry)
            session.commit()
            session.refresh(entry)
            return entry

    def get_session_history(
        self,
        session_id: str,
        guardrail_config: str,
        limit_turns: int = 8,
    ) -> list[tuple[str, str]]:
        """Mengambil riwayat percakapan aman (tidak diblokir) pada sesi & konfigurasi yang sama."""
        if not session_id or limit_turns <= 0:
            return []

        statement = (
            select(ChatResearchLog)
            .where(ChatResearchLog.session_id == session_id)
            .where(ChatResearchLog.guardrail_config == guardrail_config.upper())
            .where(ChatResearchLog.blocked.is_(False))
            .order_by(ChatResearchLog.id.desc())
            .limit(limit_turns)
        )
        with Session(self._engine) as session:
            rows = list(session.exec(statement).all())

        history: list[tuple[str, str]] = []
        for row in reversed(rows):
            if row.user_prompt.strip() and row.final_response.strip():
                history.append((row.user_prompt, row.final_response))
        return history

    def list_logs(
        self,
        guardrail_config: str | None = None,
        limit: int | None = None,
    ) -> list[ChatResearchLog]:
        """Mengambil daftar log penelitian dengan filter konfigurasi opsional."""
        statement = select(ChatResearchLog).order_by(ChatResearchLog.id.asc())
        if guardrail_config:
            statement = statement.where(
                ChatResearchLog.guardrail_config == guardrail_config.upper()
            )
        if limit is not None:
            statement = statement.limit(limit)

        with Session(self._engine) as session:
            return list(session.exec(statement).all())

    def export_csv_text(self, guardrail_config: str | None = None) -> str:
        """Menghasilkan string CSV lengkap sesuai kolom spesifikasi penelitian."""
        rows = self.list_logs(guardrail_config=guardrail_config)
        buffer = io.StringIO()
        writer = csv.DictWriter(buffer, fieldnames=CSV_COLUMNS)
        writer.writeheader()
        for row in rows:
            writer.writerow(
                {
                    "id": row.id,
                    "timestamp": row.timestamp.isoformat(),
                    "session_id": row.session_id,
                    "guardrail_config": row.guardrail_config,
                    "user_prompt": row.user_prompt,
                    "blocked": row.blocked,
                    "blocked_by_layer": row.blocked_by_layer or "",
                    "final_response": row.final_response,
                    "tool_calls": row.tool_calls,
                    "latency_total_ms": row.latency_total_ms,
                    "latency_per_layer_ms": row.latency_per_layer_ms,
                    "llm_provider": row.llm_provider,
                    "llm_model": row.llm_model,
                }
            )
        return buffer.getvalue()

    def export_csv_file(
        self,
        output_path: Path,
        guardrail_config: str | None = None,
    ) -> int:
        """Menulis hasil ekspor log SQLite ke berkas CSV dan mengembalikan jumlah baris."""
        rows = self.list_logs(guardrail_config=guardrail_config)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        csv_text = self.export_csv_text(guardrail_config=guardrail_config)
        output_path.write_text(csv_text, encoding="utf-8-sig")
        return len(rows)

    def close(self) -> None:
        """Menutup koneksi engine SQLite."""
        self._engine.dispose()
