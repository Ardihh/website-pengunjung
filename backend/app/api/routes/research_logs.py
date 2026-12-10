"""Endpoint penelitian untuk melihat ringkasan log SQLite dan mengekspornya ke CSV."""

from typing import Annotated, Literal

from fastapi import APIRouter, Query, Request, Response

from app.services.log_service import ResearchLogService

router = APIRouter(prefix="/api/research/logs", tags=["Penelitian"])


@router.get(
    "",
    summary="Ambil daftar log penelitian percakapan /api/chat",
)
async def list_research_logs(
    request: Request,
    guardrail_config: Annotated[
        Literal["A", "B", "C", "D", "E"] | None,
        Query(description="Filter berdasarkan konfigurasi guardrail (A–E)."),
    ] = None,
    limit: Annotated[int, Query(ge=1, le=5000)] = 200,
) -> dict:
    """Mengembalikan ringkasan log penelitian dari SQLite untuk inspeksi."""
    log_service: ResearchLogService = request.app.state.log_service
    rows = log_service.list_logs(guardrail_config=guardrail_config, limit=limit)
    return {
        "total": len(rows),
        "logs": [row.model_dump() for row in rows],
    }


@router.get(
    "/export",
    summary="Ekspor seluruh log penelitian /api/chat ke berkas CSV",
)
async def export_research_logs_csv(
    request: Request,
    guardrail_config: Annotated[
        Literal["A", "B", "C", "D", "E"] | None,
        Query(description="Filter ekspor berdasarkan konfigurasi guardrail (A–E)."),
    ] = None,
) -> Response:
    """Mengekspor tabel log penelitian SQLite ke format CSV siap dianalisis."""
    log_service: ResearchLogService = request.app.state.log_service
    csv_content = log_service.export_csv_text(guardrail_config=guardrail_config)
    suffix = f"_{guardrail_config}" if guardrail_config else ""
    filename = f"research_logs{suffix}.csv"
    return Response(
        content=csv_content.encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )
