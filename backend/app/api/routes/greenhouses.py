"""Endpoint publik read-only untuk membaca data sensor greenhouse dari cache gateway."""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Request, status

from app.core.exceptions import GreenhouseNotFoundError
from app.models.greenhouse import GreenhouseListResponse, GreenhouseStatus
from app.services.cache_service import SensorCacheService

router = APIRouter(prefix="/api/greenhouses", tags=["Greenhouse"])


@router.get(
    "",
    response_model=GreenhouseListResponse,
    summary="Ambil ringkasan semua greenhouse",
)
async def list_greenhouses(request: Request) -> GreenhouseListResponse:
    """Mengembalikan status seluruh greenhouse yang terdaftar dari cache memori (tanpa akses langsung ke HA)."""
    cache_service: SensorCacheService = request.app.state.cache_service
    return cache_service.get_all_greenhouses()


@router.get(
    "/{gh_id}",
    response_model=GreenhouseStatus,
    summary="Ambil detail satu greenhouse",
)
async def get_greenhouse_detail(
    request: Request,
    gh_id: Annotated[
        str,
        Path(
            pattern=r"^[a-zA-Z0-9_-]{1,32}$",
            description="Identifier greenhouse yang terdaftar di whitelist (mis. gh1).",
        ),
    ],
) -> GreenhouseStatus:
    """Mengembalikan detail sensor terkurasi satu greenhouse dari cache memori."""
    cache_service: SensorCacheService = request.app.state.cache_service
    try:
        return cache_service.get_greenhouse(gh_id)
    except GreenhouseNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Greenhouse tidak ditemukan dalam daftar whitelist.",
        ) from exc
