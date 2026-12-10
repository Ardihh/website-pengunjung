"""Endpoint pemeriksaan kesehatan layanan backend."""

from fastapi import APIRouter, Request

from app.models.greenhouse import HealthResponse
from app.services.cache_service import SensorCacheService
from app.services.whitelist import EntityWhitelist

router = APIRouter(tags=["Kesehatan"])


@router.get("/api/health", response_model=HealthResponse, summary="Cek kesehatan layanan")
async def health_check(request: Request) -> HealthResponse:
    """Mengembalikan status kesehatan backend dan status inisialisasi cache sensor."""
    cache_service: SensorCacheService = request.app.state.cache_service
    whitelist: EntityWhitelist = request.app.state.whitelist
    settings = request.app.state.settings
    return HealthResponse(
        status="ok",
        service="agro-gateway",
        cache_initialized=cache_service.cache_initialized,
        last_cache_refresh=cache_service.last_cache_refresh,
        greenhouse_count=len(whitelist.list_greenhouses()),
        guardrail_config=settings.guardrail_config,
    )
