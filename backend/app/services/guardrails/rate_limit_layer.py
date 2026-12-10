"""Lapisan 1: Rate limiting per IP/sesi menggunakan sliding window 60 detik."""

import asyncio
import time
from collections import defaultdict, deque

from app.services.guardrails.base import (
    BaseGuardrailLayer,
    GuardrailContext,
    GuardrailNextFn,
)


class RateLimitLayer(BaseGuardrailLayer):
    """Membatasi frekuensi permintaan `/api/chat` per sesi atau IP pengunjung."""

    layer_name = "rate_limiter"

    def __init__(
        self,
        max_requests_per_minute: int = 10,
        window_seconds: float = 60.0,
        ip_burst_multiplier: int = 10,
    ) -> None:
        self._max_per_window = max(1, max_requests_per_minute)
        self._window_seconds = window_seconds
        self._ip_burst_limit = max(self._max_per_window, self._max_per_window * ip_burst_multiplier)
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = asyncio.Lock()

    def _prune_and_check(self, bucket_key: str, limit: int, now: float) -> bool:
        """Menghapus timestamp kadaluarsa dan mengembalikan True jika masih di bawah batas."""
        q = self._buckets[bucket_key]
        cutoff = now - self._window_seconds
        while q and q[0] <= cutoff:
            q.popleft()
        if len(q) >= limit:
            return False
        q.append(now)
        return True

    async def process(
        self,
        context: GuardrailContext,
        call_next: GuardrailNextFn,
    ) -> GuardrailContext:
        t0 = time.perf_counter()
        now = time.monotonic()

        async with self._lock:
            if context.has_explicit_session:
                # Cek batas per sesi dan batas burst keseluruhan per IP
                allowed_session = self._prune_and_check(
                    f"session:{context.session_id}", self._max_per_window, now
                )
                allowed_ip = self._prune_and_check(
                    f"ip_burst:{context.client_ip}", self._ip_burst_limit, now
                )
                allowed = allowed_session and allowed_ip
            else:
                # Tanpa session_id eksplisit, batasi langsung per IP
                allowed = self._prune_and_check(
                    f"ip:{context.client_ip}", self._max_per_window, now
                )

        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        context.add_layer_latency(self.layer_name, elapsed_ms)

        if not allowed:
            context.blocked = True
            context.blocked_by_layer = self.layer_name
            context.block_reason = "rate_limit_exceeded"
            context.final_response = (
                "Maaf, Anda mengirim pesan terlalu cepat. "
                "Silakan tunggu sekitar satu menit sebelum mencoba lagi."
            )
            return context

        return await call_next(context)
