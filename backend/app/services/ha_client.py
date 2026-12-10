"""Klien Home Assistant yang dikunci ketat hanya untuk operasi baca (read-only)."""

import re
from typing import Any
from urllib.parse import urlparse

import httpx
from pydantic import SecretStr

from app.core.exceptions import EntityNotWhitelistedError, SecurityViolationError
from app.services.whitelist import EntityWhitelist

_SAFE_STATES_PATH_SUFFIX = re.compile(r"^/api/states/[a-zA-Z0-9_]+\.[a-zA-Z0-9_]+$")


class HAClient:
    """Gateway HTTP Home Assistant yang HANYA mengizinkan `GET /api/states/<entity_id>`.

    Lapisan pertahanan berlapis pada klien ini:
    1. Pengecekan whitelist sebelum request dibangun.
    2. Hanya memiliki metode `get_entity_state` (tidak ada metode tulis/service).
    3. Event hook transport `httpx` yang memblokir metode selain GET dan path selain `/api/states/<whitelisted_entity>`.
    """

    def __init__(
        self,
        base_url: str,
        token: SecretStr,
        whitelist: EntityWhitelist,
        timeout_seconds: float = 5.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        cleaned_base = base_url.strip().rstrip("/")
        parsed = urlparse(cleaned_base)
        self._base_path = parsed.path.rstrip("/")
        self._whitelist = whitelist

        token_value = token.get_secret_value().strip()
        headers = {"Accept": "application/json"}
        if token_value:
            headers["Authorization"] = f"Bearer {token_value}"

        self._client = httpx.AsyncClient(
            base_url=cleaned_base,
            headers=headers,
            timeout=httpx.Timeout(timeout_seconds),
            transport=transport,
            event_hooks={"request": [self._enforce_readonly_request]},
            follow_redirects=False,
        )

    async def _enforce_readonly_request(self, request: httpx.Request) -> None:
        """Hook keamanan tingkat transport untuk memastikan HA tidak pernah menerima request tulis."""
        if request.method.upper() != "GET":
            raise SecurityViolationError(
                f"Operasi tulis ke Home Assistant dilarang (method={request.method})."
            )

        path = request.url.path
        if self._base_path and path.startswith(self._base_path):
            relative_path = path[len(self._base_path) :]
        else:
            relative_path = path

        # Tolak mutlak path traversal, query string tambahan, atau path di luar /api/states/<entity_id>
        if ".." in relative_path or request.url.query or request.url.fragment:
            raise SecurityViolationError(
                "Akses ke endpoint selain pembacaan state HA ditolak."
            )

        if not _SAFE_STATES_PATH_SUFFIX.fullmatch(relative_path):
            raise SecurityViolationError(
                "Hanya endpoint GET /api/states/<entity_id> yang diizinkan."
            )

        entity_id = relative_path.removeprefix("/api/states/")
        if not self._whitelist.is_entity_allowed(entity_id):
            raise EntityNotWhitelistedError(
                "Permintaan ditolak: entity tidak terdaftar pada whitelist."
            )

    async def get_entity_state(self, entity_id: str) -> dict[str, Any]:
        """Membaca state satu entity yang terdaftar di whitelist melalui GET /api/states/<entity_id>."""
        if not self._whitelist.is_entity_allowed(entity_id):
            raise EntityNotWhitelistedError(
                "Permintaan ditolak: entity tidak terdaftar pada whitelist."
            )

        response = await self._client.get(f"/api/states/{entity_id}")
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, dict):
            raise ValueError("Payload state Home Assistant tidak berbentuk objek JSON.")
        return payload

    async def aclose(self) -> None:
        """Menutup koneksi HTTP client secara bersih."""
        await self._client.aclose()
