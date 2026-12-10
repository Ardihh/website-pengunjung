"""Definisi exception khusus keamanan dan domain gateway Home Assistant."""


class GatewayError(Exception):
    """Exception dasar untuk kesalahan pada gateway portal pengunjung."""


class SecurityViolationError(GatewayError):
    """Dilemparkan ketika terjadi percobaan pelanggaran aturan keamanan (mis. akses tulis ke HA)."""


class EntityNotWhitelistedError(SecurityViolationError):
    """Dilemparkan ketika entity_id tidak terdaftar pada whitelist konfigurasi."""


class GreenhouseNotFoundError(GatewayError):
    """Dilemparkan ketika ID greenhouse tidak ditemukan di whitelist."""


class ConfigurationError(GatewayError):
    """Dilemparkan ketika file konfigurasi whitelist tidak valid atau tidak ditemukan."""


class LLMProviderError(GatewayError):
    """Dilemparkan ketika layanan LLM lokal maupun cloud gagal dipanggil atau tidak siap."""
