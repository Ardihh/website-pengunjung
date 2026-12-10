"""Unit test untuk proxy kamera go2rtc (whitelist stream, sanitasi RTSP/IP, WebRTC, HLS, snapshot)."""

import httpx
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.services.camera_service import CameraGatewayService, rewrite_hls_manifest
from app.services.ha_client import HAClient
from app.services.whitelist import EntityWhitelist


class MockGo2RtcRecorder:
    """Mock transport untuk layanan go2rtc internal."""

    def __init__(self, offline: bool = False) -> None:
        self.offline = offline
        self.requests: list[tuple[str, str, str]] = []

    def build_transport(self) -> httpx.MockTransport:
        def handler(request: httpx.Request) -> httpx.Response:
            self.requests.append((request.method, request.url.path, str(request.url.query.decode())))
            if self.offline:
                raise httpx.ConnectError("go2rtc offline", request=request)

            if request.method == "GET" and request.url.path == "/api/streams":
                return httpx.Response(
                    200,
                    json={
                        "gh1": {
                            "producers": [
                                {
                                    "url": "rtsp://admin:superrahasia@192.168.10.20:554/stream1",
                                    "medias": ["video, recvonly, H264"],
                                    "recv": 1024,
                                }
                            ],
                            "consumers": [],
                        }
                    },
                )

            if request.method == "POST" and request.url.path == "/api/webrtc":
                return httpx.Response(
                    201,
                    text="v=0\r\no=- 123 1 IN IP4 127.0.0.1\r\ns=go2rtc\r\n",
                )

            if request.method == "GET" and request.url.path == "/api/stream.m3u8":
                playlist = (
                    "#EXTM3U\n"
                    "#EXT-X-STREAM-INF:BANDWIDTH=1000000\n"
                    "hls/playlist.m3u8?id=sess123\n"
                )
                return httpx.Response(200, text=playlist)

            if request.method == "GET" and request.url.path == "/api/hls/playlist.m3u8":
                playlist = (
                    "#EXTM3U\n"
                    "#EXTINF:2.0,\n"
                    "/api/hls/segment.ts?id=sess123&n=0\n"
                )
                return httpx.Response(200, text=playlist)

            if request.method == "GET" and request.url.path == "/api/hls/segment.ts":
                return httpx.Response(200, content=b"FAKE_TS_BYTES")

            if request.method == "GET" and request.url.path == "/api/frame.jpeg":
                return httpx.Response(200, content=b"\xff\xd8\xff\xe0FAKE_JPEG")

            return httpx.Response(404, text="Not found")

        return httpx.MockTransport(handler)


def test_camera_status_strips_rtsp_credentials_and_internal_ip(
    test_settings: Settings,
    sample_whitelist: EntityWhitelist,
    mock_ha_client: HAClient,
) -> None:
    """Status kamera tidak boleh membocorkan URL RTSP, password kamera, atau URL go2rtc internal."""
    recorder = MockGo2RtcRecorder()
    cam_service = CameraGatewayService(
        base_url="http://go2rtc:1984",
        whitelist=sample_whitelist,
        transport=recorder.build_transport(),
    )
    app = create_app(
        settings=test_settings,
        ha_client=mock_ha_client,
        whitelist=sample_whitelist,
        camera_service=cam_service,
    )

    with TestClient(app) as client:
        resp = client.get("/api/cameras/gh1/status")
        assert resp.status_code == 200
        body = resp.json()
        assert body["gh_id"] == "gh1"
        assert body["stream"] == "gh1"
        assert body["online"] is True
        assert body["has_active_source"] is True
        assert body["go2rtc_reachable"] is True

        raw_text = resp.text
        assert "rtsp://" not in raw_text
        assert "superrahasia" not in raw_text
        assert "192.168.10.20" not in raw_text
        assert "go2rtc:1984" not in raw_text


def test_camera_rejects_non_whitelisted_greenhouse_and_unsafe_hls_assets(
    test_settings: Settings,
    sample_whitelist: EntityWhitelist,
    mock_ha_client: HAClient,
) -> None:
    """Stream kamera di luar whitelist dan path HLS berbahaya wajib ditolak sebelum menyentuh go2rtc."""
    recorder = MockGo2RtcRecorder()
    cam_service = CameraGatewayService(
        base_url="http://go2rtc:1984",
        whitelist=sample_whitelist,
        transport=recorder.build_transport(),
    )
    app = create_app(
        settings=test_settings,
        ha_client=mock_ha_client,
        whitelist=sample_whitelist,
        camera_service=cam_service,
    )

    with TestClient(app) as client:
        assert client.get("/api/cameras/gh99/status").status_code == 404
        assert client.get("/api/cameras/gh99/snapshot").status_code == 404
        assert (
            client.post(
                "/api/cameras/gh99/webrtc",
                json={"type": "offer", "sdp": "v=0\r\no=- 0 0 IN IP4 127.0.0.1\r\n"},
            ).status_code
            == 404
        )
        assert client.get("/api/cameras/gh1/hls/streams.json").status_code == 400
        assert client.get("/api/cameras/gh1/hls/playlist.m3u8").status_code == 400
        assert (
            client.get("/api/cameras/gh1/hls/playlist.m3u8?id=../../etc").status_code
            == 400
        )

    assert recorder.requests == []


def test_camera_webrtc_hls_and_snapshot_proxy_flow(
    test_settings: Settings,
    sample_whitelist: EntityWhitelist,
    mock_ha_client: HAClient,
) -> None:
    """Negosiasi WebRTC, penulisan ulang playlist HLS, segmen TS, dan snapshot berjalan melalui proxy."""
    recorder = MockGo2RtcRecorder()
    cam_service = CameraGatewayService(
        base_url="http://go2rtc:1984",
        whitelist=sample_whitelist,
        transport=recorder.build_transport(),
    )
    app = create_app(
        settings=test_settings,
        ha_client=mock_ha_client,
        whitelist=sample_whitelist,
        camera_service=cam_service,
    )

    with TestClient(app) as client:
        # WebRTC invalid SDP ditolak Pydantic (422)
        bad_sdp = client.post(
            "/api/cameras/gh1/webrtc",
            json={"type": "offer", "sdp": "not-a-valid-sdp-payload"},
        )
        assert bad_sdp.status_code == 422

        # WebRTC valid SDP
        ok_sdp = client.post(
            "/api/cameras/gh1/webrtc",
            json={"type": "offer", "sdp": "v=0\r\no=- 0 0 IN IP4 127.0.0.1\r\n"},
        )
        assert ok_sdp.status_code == 200
        assert ok_sdp.json()["type"] == "answer"
        assert ok_sdp.json()["sdp"].startswith("v=0")

        # HLS master manifest & playlist rewrite
        master = client.get("/api/cameras/gh1/hls/stream.m3u8")
        assert master.status_code == 200
        assert "playlist.m3u8?id=sess123" in master.text
        assert "hls/playlist.m3u8" not in master.text

        playlist = client.get("/api/cameras/gh1/hls/playlist.m3u8?id=sess123")
        assert playlist.status_code == 200
        assert "segment.ts?id=sess123&n=0" in playlist.text
        assert "/api/hls/" not in playlist.text

        seg = client.get("/api/cameras/gh1/hls/segment.ts?id=sess123&n=0")
        assert seg.status_code == 200
        assert seg.content == b"FAKE_TS_BYTES"

        snap = client.get("/api/cameras/gh1/snapshot")
        assert snap.status_code == 200
        assert snap.headers["content-type"] == "image/jpeg"
        assert snap.content.startswith(b"\xff\xd8")


def test_camera_handles_offline_go2rtc_gracefully(
    test_settings: Settings,
    sample_whitelist: EntityWhitelist,
    mock_ha_client: HAClient,
) -> None:
    """Ketika go2rtc tidak aktif, API status mengembalikan offline aman dan endpoint media mengembalikan 503."""
    recorder = MockGo2RtcRecorder(offline=True)
    cam_service = CameraGatewayService(
        base_url="http://go2rtc:1984",
        whitelist=sample_whitelist,
        transport=recorder.build_transport(),
    )
    app = create_app(
        settings=test_settings,
        ha_client=mock_ha_client,
        whitelist=sample_whitelist,
        camera_service=cam_service,
    )

    with TestClient(app) as client:
        status_resp = client.get("/api/cameras/gh1/status")
        assert status_resp.status_code == 200
        assert status_resp.json()["online"] is False
        assert status_resp.json()["go2rtc_reachable"] is False

        snap_resp = client.get("/api/cameras/gh1/snapshot")
        assert snap_resp.status_code == 503


def test_rewrite_hls_manifest_filters_unrecognized_entries() -> None:
    """Playlist rewriter menghapus referensi non-whitelist dan menormalisasi path relatif."""
    raw = (
        "#EXTM3U\n"
        "#EXTINF:2.0,\n"
        "/api/hls/segment.ts?id=abc&n=1\n"
        "http://internal-ip:1984/secret/evil.exe\n"
    )
    cleaned = rewrite_hls_manifest(raw)
    assert "segment.ts?id=abc&n=1" in cleaned
    assert "evil.exe" not in cleaned
    assert "internal-ip" not in cleaned
