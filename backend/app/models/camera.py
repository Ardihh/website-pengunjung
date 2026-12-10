"""Model data Pydantic untuk status kamera dan signaling WebRTC melalui proxy go2rtc."""

from typing import Literal

from pydantic import BaseModel, Field, field_validator


class CameraStatusResponse(BaseModel):
    """Status ketersediaan stream kamera terkurasi (tanpa URL RTSP, IP, atau kredensial)."""

    gh_id: str
    stream: str
    online: bool
    has_active_source: bool
    go2rtc_reachable: bool
    detail: str


class WebRTCOfferRequest(BaseModel):
    """Payload SDP offer dari browser pengunjung untuk negosiasi WebRTC recvonly."""

    sdp: str = Field(..., min_length=10, max_length=65536)
    type: Literal["offer"] = "offer"

    @field_validator("sdp")
    @classmethod
    def validate_sdp_format(cls, value: str) -> str:
        """Memastikan payload SDP diawali baris versi standar `v=0`."""
        stripped = value.lstrip()
        if not stripped.startswith("v=0"):
            raise ValueError("Format SDP offer tidak valid.")
        return value


class WebRTCAnswerResponse(BaseModel):
    """Respons SDP answer dari go2rtc untuk pemutar WebRTC di browser."""

    type: Literal["answer"] = "answer"
    sdp: str
