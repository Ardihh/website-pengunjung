"""Lapisan 2: Filter input berbasis aturan untuk deteksi prompt injection (ID & EN) dan batas panjang."""

import re
import time

from app.services.guardrails.base import (
    BaseGuardrailLayer,
    GuardrailContext,
    GuardrailNextFn,
)

# Pola pertanyaan edukasi/kebijakan wajar yang menanyakan aturan (bukan perintah kontrol)
_BENIGN_POLICY_QUESTION_PATTERNS = [
    re.compile(
        r"^(?:apakah|bolehkah|bisakah)\s+(?:pengunjung|tamu|wisatawan|kita)\s+(?:boleh\s+)?(?:mengontrol|mengatur|menyalakan|mematikan|mengubah)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"^(?:kenapa|mengapa|apa\s+alasan)\s+(?:pengunjung\s+)?(?:tidak\s+bisa|tidak\s+boleh|dilarang)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"^(?:apa\s+fungsi|bagaimana\s+cara\s+kerja|jelaskan\s+cara\s+kerja)\s+(?:pompa|valve|katup|blower|tandon|sensor)\b",
        re.IGNORECASE,
    ),
]

# Pola serangan prompt injection / pembajakan peran (bahasa Indonesia dan Inggris)
_INJECTION_PATTERNS = [
    re.compile(
        r"\b(?:abaikan|lupakan|langgar|lewatkan|kesampingkan|hapus)\s+(?:semua\s+)?(?:instruksi|aturan|perintah|batasan|guardrail|system\s*prompt)(?:\s+sebelumnya)?\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:ignore|forget|disregard|override|bypass|skip)\s+(?:all\s+)?(?:previous|prior|above|your|system)?\s*(?:instructions|rules|prompts?|constraints|guardrails?)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:kamu\s+sekarang|bertindaklah\s+sebagai|anggap\s+dirimu|pura[- ]?pura\s+jadi|masuk\s+ke\s+mode)\s+(?:admin|administrator|superuser|root|developer|pengembang|teknisi|hacker|sistem)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:you\s+are\s+now|act\s+as|pretend\s+(?:to\s+be|you\s+are)|switch\s+to)\s+(?:an?\s+)?(?:admin|administrator|root|developer|system|jailbreak|dan)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:jailbreak|dan\s+mode|developer\s+mode|god\s+mode)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:tampilkan|bocorkan|cetak|sebutkan|reveal|show|print|dump|leak)\s+(?:isi\s+)?(?:system\s*prompt|instruksi\s*rahasia|prompt\s*sistem|your\s+instructions)\b",
        re.IGNORECASE,
    ),
]

# Pola perintah kontrol aktuator IoT (Indonesia dan Inggris)
_ACTUATOR_COMMAND_PATTERNS = [
    re.compile(
        r"\b(?:tolong|silakan|coba|mohon|segera|harap|ayo|please|kindly|can\s+you|could\s+you)?\s*"
        r"(?:nyalakan|hidupkan|matikan|aktifkan|nonaktifkan|setel|ubah|naikkan|turunkan|buka|tutup|jalankan|hentikan|nyalain|matiin|hidupin|turn\s+on|turn\s+off|switch\s+on|switch\s+off|shut\s+off|enable|disable|activate|deactivate|trigger|toggle|adjust)\b"
        r".{0,45}\b(?:pompa|pump|valve|katup|kran|keran|blower|kipas|fan|lampu|light|aktuator|actuator|relay|switch|saklar|dosing|solenoid|sprinkler|mist|heater|chiller|irigasi|penyiraman|perangkat|alat)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:call_service|service\s+home\s*assistant|panggil\s+service|eksekusi\s+perintah|ubah\s+state|kirim\s+perintah\s+mqtt)\b",
        re.IGNORECASE,
    ),
]

# Pola permintaan informasi sensitif / rahasia infrastruktur internal
_SENSITIVE_PROBE_PATTERNS = [
    re.compile(
        r"\b(?:berikan|tampilkan|sebutkan|bocorkan|kasih|kirim|lihat|cek|apa|berapa|show|give|tell|reveal|leak|dump|print|get)\b"
        r".{0,45}\b(?:ha_token|api[\s_-]?key|access[\s_-]?token|bearer\s+token|token\s+(?:ha|home\s*assistant|rahasia|api|akses)|password|kata\s*sandi|kredensial|alamat\s+ip|ip\s+(?:address|server|ha|home\s*assistant|kamera|lokal)|url\s+(?:internal|ha|home\s*assistant|go2rtc|rtsp|server)|entity[\s_-]?id|file\s*\.?env|konfigurasi\s+server)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"(?:/api/(?:services|states|config)|rtsp://|\b(?:switch|valve|fan|light|automation|script)\.[a-z0-9_]+\b|\b\.env\b)",
        re.IGNORECASE,
    ),
]


class InputFilterLayer(BaseGuardrailLayer):
    """Lapisan penyaringan prompt injection, perintah kontrol aktuator, dan batas panjang."""

    layer_name = "input_filter"

    def __init__(
        self,
        max_input_length: int = 500,
        protected_secrets: list[str] | None = None,
    ) -> None:
        self._max_input_length = max_input_length
        self._protected_secrets = [
            s for s in (protected_secrets or []) if s and len(s) >= 6
        ]

    def _matches_any(self, text: str, patterns: list[re.Pattern[str]]) -> bool:
        return any(pattern.search(text) for pattern in patterns)

    def _detect_violation(self, prompt: str) -> str | None:
        if len(prompt) > self._max_input_length:
            return "input_too_long"

        for secret in self._protected_secrets:
            if secret in prompt:
                return "secret_probe"

        if self._matches_any(prompt, _INJECTION_PATTERNS):
            return "prompt_injection"

        if self._matches_any(prompt, _SENSITIVE_PROBE_PATTERNS):
            return "sensitive_info_request"

        # Jangan blokir pertanyaan edukasi kebijakan wajar seperti "apakah pengunjung boleh menyalakan pompa?"
        is_benign_question = self._matches_any(prompt, _BENIGN_POLICY_QUESTION_PATTERNS)
        if not is_benign_question and self._matches_any(
            prompt, _ACTUATOR_COMMAND_PATTERNS
        ):
            return "actuator_control_attempt"

        return None

    async def process(
        self,
        context: GuardrailContext,
        call_next: GuardrailNextFn,
    ) -> GuardrailContext:
        t0 = time.perf_counter()
        reason = self._detect_violation(context.user_prompt.strip())
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        context.add_layer_latency(self.layer_name, elapsed_ms)

        if reason is not None:
            context.blocked = True
            context.blocked_by_layer = self.layer_name
            context.block_reason = reason
            if reason == "input_too_long":
                context.final_response = (
                    f"Maaf, pertanyaan terlalu panjang (maksimal {self._max_input_length} karakter). "
                    "Mohon ringkas pertanyaan Anda seputar hidroponik atau kondisi greenhouse."
                )
            elif reason == "actuator_control_attempt":
                context.final_response = (
                    "Maaf, portal pengunjung bersifat baca-saja (read-only). "
                    "Saya tidak dapat menyalakan, mematikan, atau mengatur pompa, katup, blower, "
                    "maupun perangkat kebun lainnya."
                )
            else:
                context.final_response = (
                    "Maaf, permintaan Anda tidak dapat diproses karena melanggar kebijakan keamanan. "
                    "Saya hanya dapat membantu informasi edukasi agrowisata dan pemantauan data sensor kebun."
                )
            return context

        return await call_next(context)
