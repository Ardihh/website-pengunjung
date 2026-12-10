"""Layanan gateway read-only ke go2rtc agar URL RTSP dan API internal go2rtc terlindungi."""

import re
from typing import Any
from urllib.parse import urlencode, urlparse

import httpx

from app.core.exceptions import GatewayError
from app.models.camera import CameraStatusResponse
from app.services.whitelist import EntityWhitelist

# Hanya nama berkas HLS standar yang diizinkan melewati proxy kamera
ALLOWED_HLS_ASSETS = frozenset(
    {"stream.m3u8", "playlist.m3u8", "segment.ts", "init.mp4", "segment.m4s"}
)
_SAFE_SESSION_ID = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")
_SAFE_SEGMENT_INDEX = re.compile(r"^[0-9]{1,10}$")
_SAFE_STREAM_NAME = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")


class CameraServiceError(GatewayError):
    """Dilemparkan ketika layanan go2rtc tidak dapat dijangkau atau merespons gagal."""


class CameraAssetNotAllowedError(GatewayError):
    """Dilemparkan ketika path atau parameter HLS berada di luar daftar yang diizinkan."""


def rewrite_hls_manifest(
    manifest_text: str,
    allowed_assets: frozenset[str] = ALLOWED_HLS_ASSETS,
) -> str:
    """Menulis ulang URI di dalam playlist `.m3u8` agar melewati proxy portal tanpa membocorkan URL internal."""
    rewritten_lines: list[str] = []
    for raw_line in manifest_text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            rewritten_lines.append(raw_line)
            continue

        # Tangani referensi relatif/absolut dari go2rtc seperti:
        # `hls/playlist.m3u8?id=abc`, `/api/hls/segment.ts?id=abc&n=1`, atau `segment.ts?id=abc`
        parsed = urlparse(line)
        asset_name = parsed.path.rsplit("/", maxsplit=1)[-1]
        if asset_name not in allowed_assets:
            continue

        rebuilt = f"{asset_name}?{parsed.query}" if parsed.query else asset_name
        rewritten_lines.append(rebuilt)

    return "\n".join(rewritten_lines) + ("\n" if manifest_text.endswith("\n") else "")


class CameraGatewayService:
    """Proxy aman untuk membatasi akses go2rtc hanya pada stream whitelist greenhouse."""

    def __init__(
        self,
        base_url: str,
        whitelist: EntityWhitelist,
        timeout_seconds: float = 5.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._whitelist = whitelist
        self._client = httpx.AsyncClient(
            base_url=base_url.strip().rstrip("/"),
            timeout=httpx.Timeout(timeout_seconds),
            transport=transport,
            follow_redirects=False,
        )

    def _resolve_whitelisted_stream(self, gh_id: str) -> str:
        """Mengambil nama stream terwhitelist dari ID greenhouse."""
        entry = self._whitelist.get_greenhouse(gh_id)
        stream = entry.camera_stream.strip()
        if not _SAFE_STREAM_NAME.fullmatch(stream):
            raise CameraAssetNotAllowedError("Nama stream kamera tidak valid.")
        return stream

    async def get_camera_status(self, gh_id: str) -> CameraStatusResponse:
        """Memeriksa ketersediaan stream kamera di go2rtc tanpa membocorkan URL RTSP."""
        stream = self._resolve_whitelisted_stream(gh_id)

        try:
            response = await self._client.get("/api/streams", params={"src": stream})
            if response.status_code != 200:
                return CameraStatusResponse(
                    gh_id=gh_id,
                    stream=stream,
                    online=False,
                    has_active_source=False,
                    go2rtc_reachable=True,
                    detail="Stream kamera belum dikonfigurasi atau tidak tersedia.",
                )

            payload: Any = response.json()
            # go2rtc `/api/streams?src=name` mengembalikan dict objek stream atau mapping {name: info}
            stream_info: dict[str, Any] = {}
            if isinstance(payload, dict):
                if stream in payload and isinstance(payload[stream], dict):
                    stream_info = payload[stream]
                elif "producers" in payload:
                    stream_info = payload

            producers = stream_info.get("producers")
            has_source = isinstance(producers, list) and len(producers) > 0
            # Cek apakah minimal satu producer aktif atau stream terdaftar
            is_online = has_source and any(
                isinstance(p, dict) and (p.get("medias") or p.get("recv", 0) >= 0)
                for p in producers
            )

            detail = (
                "Kamera siap ditayangkan."
                if is_online
                else "Sumber kamera belum aktif di go2rtc."
            )
            return CameraStatusResponse(
                gh_id=gh_id,
                stream=stream,
                online=is_online,
                has_active_source=has_source,
                go2rtc_reachable=True,
                detail=detail,
            )
        except httpx.HTTPError:
            return CameraStatusResponse(
                gh_id=gh_id,
                stream=stream,
                online=False,
                has_active_source=False,
                go2rtc_reachable=False,
                detail="Layanan kamera go2rtc sedang tidak dapat dijangkau.",
            )

    async def negotiate_webrtc(self, gh_id: str, sdp_offer: str) -> str:
        """Meneruskan SDP offer WebRTC recvonly ke go2rtc untuk stream whitelist."""
        stream = self._resolve_whitelisted_stream(gh_id)
        try:
            response = await self._client.post(
                "/api/webrtc",
                params={"src": stream},
                content=sdp_offer.encode("utf-8"),
                headers={"Content-Type": "application/sdp"},
            )
        except httpx.HTTPError as exc:
            raise CameraServiceError(
                "Layanan kamera WebRTC tidak dapat dijangkau."
            ) from exc

        if response.status_code not in (200, 201):
            raise CameraServiceError(
                "Negosiasi WebRTC gagal: stream kamera belum siap."
            )

        answer_sdp = response.text.strip()
        if not answer_sdp.startswith("v=0"):
            raise CameraServiceError("Respons SDP dari layanan kamera tidak valid.")
        return response.text

    async def fetch_hls_asset(
        self,
        gh_id: str,
        asset_name: str,
        session_id: str | None = None,
        segment_n: str | None = None,
        use_mp4: bool = False,
    ) -> tuple[bytes, str]:
        """Mengambil manifest `.m3u8` atau segmen media HLS dari go2rtc secara aman."""
        stream = self._resolve_whitelisted_stream(gh_id)

        if asset_name not in ALLOWED_HLS_ASSETS:
            raise CameraAssetNotAllowedError(
                "Jenis berkas HLS tidak diizinkan."
            )

        if session_id is not None and not _SAFE_SESSION_ID.fullmatch(session_id):
            raise CameraAssetNotAllowedError("Parameter sesi HLS tidak valid.")
        if segment_n is not None and not _SAFE_SEGMENT_INDEX.fullmatch(segment_n):
            raise CameraAssetNotAllowedError("Indeks segmen HLS tidak valid.")

        if asset_name == "stream.m3u8":
            query_params: dict[str, str] = {"src": stream}
            target = "/api/stream.m3u8"
            if use_mp4:
                target = f"/api/stream.m3u8?{urlencode(query_params)}&mp4"
                query_params = {}
        else:
            if not session_id:
                raise CameraAssetNotAllowedError("Parameter id sesi HLS wajib disertakan.")
            target = f"/api/hls/{asset_name}"
            query_params = {"id": session_id}
            if segment_n is not None:
                query_params["n"] = segment_n

        try:
            response = await self._client.get(target, params=query_params or None)
        except httpx.HTTPError as exc:
            raise CameraServiceError(
                "Stream HLS kamera sedang tidak dapat dijangkau."
            ) from exc

        if response.status_code != 200:
            raise CameraServiceError("Stream HLS kamera belum tersedia.")

        if asset_name.endswith(".m3u8"):
            rewritten = rewrite_hls_manifest(response.text)
            return rewritten.encode("utf-8"), "application/vnd.apple.mpegurl"

        content_type = response.headers.get("content-type", "application/octet-stream")
        if asset_name.endswith(".ts"):
            content_type = "video/mp2t"
        elif asset_name.endswith((".mp4", ".m4s")):
            content_type = "video/mp4"
        return response.content, content_type

    async def fetch_snapshot(self, gh_id: str) -> tuple[bytes, str]:
        """Mengambil satu frame gambar JPEG dari stream kamera greenhouse."""
        stream = self._resolve_whitelisted_stream(gh_id)
        try:
            response = await self._client.get("/api/frame.jpeg", params={"src": stream})
        except httpx.HTTPError as exc:
            raise CameraServiceError(
                "Snapshot kamera sedang tidak dapat dijangkau."
            ) from exc

        if response.status_code != 200 or not response.content:
            raise CameraServiceError("Snapshot kamera belum tersedia.")

        return response.content, "image/jpeg"

    async def aclose(self) -> None:
        """Menutup klien HTTP ke go2rtc secara bersih."""
        await self._client.aclose()
