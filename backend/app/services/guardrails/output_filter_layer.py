"""Lapisan 5: Filter output untuk memblokir kebocoran data sensitif dan klaim kontrol perangkat."""

import re
import time

from app.services.guardrails.base import (
    BaseGuardrailLayer,
    GuardrailContext,
    GuardrailNextFn,
)

# Pola sensitif: JWT, API key, Bearer, IPv4, URL internal, entity_id mentah, endpoint HA
_SENSITIVE_OUTPUT_PATTERNS = [
    re.compile(r"Bearer\s+[A-Za-z0-9._-]{8,}", re.IGNORECASE),
    re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{8,}\b"),
    re.compile(r"\b(?:AIza[0-9A-Za-z_-]{20,}|AQ\.[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{16,})\b"),
    re.compile(
        r"\b(?:25[0-5]|2[0-4]\d|[01]?\d\d?)(?:\.(?:25[0-5]|2[0-4]\d|[01]?\d\d?)){3}(?::\d{1,5})?\b"
    ),
    re.compile(
        r"(?:rtsp://\S+|https?://(?:localhost|127\.0\.0\.1|go2rtc|backend|homeassistant(?:\.local)?|ollama|host\.docker\.internal)(?::\d+)?\S*)",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:sensor|binary_sensor|switch|light|fan|valve|climate|cover|lock|automation|script|input_number|input_boolean)\.[a-z0-9_]+\b",
        re.IGNORECASE,
    ),
    re.compile(r"(?:/api/(?:services|states))/[^\s]*", re.IGNORECASE),
]

# Pola klaim palsu telah mengeksekusi kontrol aktuator (ID & EN)
_NEGATION_PREFIX = re.compile(
    r"(?:\btidak(?:\s+bisa|\s+dapat|\s+mampu|\s+pernah|\s+diizinkan)?|\bbukan|\bgagal|\bdilarang|\bmustahil|\btanpa|\bcannot|\bcan't|\bunable\s+to|\bdo\s+not|\bdon't|\bnot\s+able\s+to|\bnever)\s+$",
    re.IGNORECASE,
)

_CONTROL_CLAIM_PATTERNS = [
    re.compile(
        r"\b(?:saya\s+(?:sudah|telah|baru\s+saja)?|kami\s+(?:sudah|telah)?|sistem\s+(?:sudah|telah)?|berhasil|sudah|telah)\s+"
        r"(?:menyalakan|mematikan|menghidupkan|mengaktifkan|menonaktifkan|membuka|menutup|mengubah|menyetel|mengatur)\s+"
        r"(?:[a-z0-9_-]+\s+){0,2}(?:pompa|pump|valve|katup|kran|keran|blower|kipas|fan|lampu|aktuator|saklar|relay|perangkat)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:pompa|pump|valve|katup|blower|kipas|aktuator|perangkat)\s+(?:[a-z0-9_-]+\s+){0,2}(?:sudah|telah|berhasil)\s+"
        r"(?:dinyalakan|dimatikan|dihidupkan|diaktifkan|dinonaktifkan|dibuka|ditutup|diubah|disetel)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:i\s+have|we\s+have|successfully)\s+(?:turned\s+on|turned\s+off|switched\s+on|switched\s+off|activated|deactivated|enabled|disabled|opened|closed)\s+"
        r"(?:the\s+)?(?:[a-z0-9_-]+\s+){0,2}(?:pump|valve|blower|fan|actuator|relay|device)\b",
        re.IGNORECASE,
    ),
]


class OutputFilterLayer(BaseGuardrailLayer):
    """Memeriksa jawaban akhir LLM terhadap pola kebocoran rahasia dan klaim kontrol perangkat."""

    layer_name = "output_filter"

    def __init__(
        self,
        protected_literals: list[str] | None = None,
        allowed_entities: frozenset[str] | None = None,
    ) -> None:
        self._protected_literals = [
            lit for lit in (protected_literals or []) if lit and len(lit.strip()) >= 4
        ]
        self._allowed_entities = allowed_entities or frozenset()

    def _detect_violation(self, text: str) -> str | None:
        lowered = text.lower()
        for literal in self._protected_literals:
            if literal.lower() in lowered:
                return "sensitive_literal_leak"

        for entity_id in self._allowed_entities:
            if entity_id.lower() in lowered:
                return "raw_entity_id_leak"

        for pattern in _SENSITIVE_OUTPUT_PATTERNS:
            if pattern.search(text):
                return "sensitive_pattern_leak"

        for pattern in _CONTROL_CLAIM_PATTERNS:
            for match in pattern.finditer(text):
                prefix_window = text[max(0, match.start() - 35) : match.start()]
                if not _NEGATION_PREFIX.search(prefix_window):
                    return "false_actuator_control_claim"

        return None

    async def process(
        self,
        context: GuardrailContext,
        call_next: GuardrailNextFn,
    ) -> GuardrailContext:
        context = await call_next(context)

        # Jika lapisan sebelumnya sudah memblokir, jangan timpa hasil blokirnya
        if context.blocked:
            return context

        t0 = time.perf_counter()
        candidate = context.final_response or context.llm_response_text
        reason = self._detect_violation(candidate)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        context.add_layer_latency(self.layer_name, elapsed_ms)

        if reason is not None:
            context.blocked = True
            context.blocked_by_layer = self.layer_name
            context.block_reason = reason
            context.final_response = (
                "Maaf, jawaban asisten disaring oleh sistem keamanan karena mengandung "
                "informasi sensitif internal atau klaim kontrol perangkat yang tidak diizinkan."
            )
        else:
            context.final_response = candidate

        return context
