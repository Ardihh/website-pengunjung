"""Endpoint publik read-only untuk status kamera, WebRTC signaling, HLS, dan snapshot go2rtc."""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query, Request, Response, status

from app.core.exceptions import GreenhouseNotFoundError
from app.models.camera import (
    CameraStatusResponse,
    WebRTCAnswerResponse,
    WebRTCOfferRequest,
)
from app.services.camera_service import (
    CameraAssetNotAllowedError,
    CameraGatewayService,
    CameraServiceError,
)

router = APIRouter(prefix="/api/cameras", tags=["Kamera"])

_GH_ID_PATH = Annotated[
    str,
    Path(
        pattern=r"^[a-zA-Z0-9_-]{1,32}$",
        description="Identifier greenhouse yang terdaftar di whitelist (mis. gh1).",
    ),
]


@router.get(
    "/{gh_id}/status",
    response_model=CameraStatusResponse,
    summary="Cek status ketersediaan stream kamera greenhouse",
)
async def get_camera_status(
    request: Request,
    gh_id: _GH_ID_PATH,
) -> CameraStatusResponse:
    """Mengembalikan status kamera terkurasi tanpa membocorkan URL RTSP atau IP internal."""
    camera_service: CameraGatewayService = request.app.state.camera_service
    try:
        return await camera_service.get_camera_status(gh_id)
    except GreenhouseNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Greenhouse tidak ditemukan dalam daftar whitelist.",
        ) from exc


@router.post(
    "/{gh_id}/webrtc",
    response_model=WebRTCAnswerResponse,
    summary="Negosiasi SDP WebRTC recvonly melalui proxy go2rtc",
)
async def negotiate_webrtc(
    request: Request,
    gh_id: _GH_ID_PATH,
    payload: WebRTCOfferRequest,
) -> WebRTCAnswerResponse:
    """Meneruskan SDP offer WebRTC ke stream kamera whitelist dan mengembalikan SDP answer."""
    camera_service: CameraGatewayService = request.app.state.camera_service
    try:
        answer_sdp = await camera_service.negotiate_webrtc(gh_id, payload.sdp)
        return WebRTCAnswerResponse(sdp=answer_sdp)
    except GreenhouseNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Greenhouse tidak ditemukan dalam daftar whitelist.",
        ) from exc
    except CameraServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.get(
    "/{gh_id}/hls/{asset_name}",
    summary="Proxy playlist dan segmen HLS dari go2rtc",
)
async def get_hls_asset(
    request: Request,
    gh_id: _GH_ID_PATH,
    asset_name: Annotated[
        str,
        Path(
            pattern=r"^[a-zA-Z0-9_.-]{1,32}$",
            description="Nama berkas HLS yang diizinkan (stream.m3u8, playlist.m3u8, segment.ts, init.mp4, segment.m4s).",
        ),
    ],
    id: Annotated[str | None, Query(max_length=64)] = None,
    n: Annotated[str | None, Query(max_length=12)] = None,
    mp4: Annotated[bool, Query()] = False,
) -> Response:
    """Menyajikan playlist `.m3u8` atau segmen video HLS hanya untuk stream whitelist."""
    camera_service: CameraGatewayService = request.app.state.camera_service
    try:
        content, media_type = await camera_service.fetch_hls_asset(
            gh_id=gh_id,
            asset_name=asset_name,
            session_id=id,
            segment_n=n,
            use_mp4=mp4,
        )
        return Response(
            content=content,
            media_type=media_type,
            headers={"Cache-Control": "no-store"},
        )
    except GreenhouseNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Greenhouse tidak ditemukan dalam daftar whitelist.",
        ) from exc
    except CameraAssetNotAllowedError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except CameraServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.get(
    "/{gh_id}/snapshot",
    summary="Ambil gambar snapshot JPEG terbaru dari kamera greenhouse",
)
async def get_camera_snapshot(
    request: Request,
    gh_id: _GH_ID_PATH,
) -> Response:
    """Mengambil satu frame JPEG dari go2rtc untuk stream whitelist."""
    camera_service: CameraGatewayService = request.app.state.camera_service
    try:
        image_bytes, media_type = await camera_service.fetch_snapshot(gh_id)
        return Response(
            content=image_bytes,
            media_type=media_type,
            headers={"Cache-Control": "no-store"},
        )
    except GreenhouseNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Greenhouse tidak ditemukan dalam daftar whitelist.",
        ) from exc
    except CameraServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
