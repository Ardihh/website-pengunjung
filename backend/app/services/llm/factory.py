"""Factory pembuatan instance provider LLM berdasarkan konfigurasi environment."""

import httpx

from app.core.config import Settings
from app.core.exceptions import ConfigurationError
from app.services.llm.base import BaseLLMProvider
from app.services.llm.cloud_providers import (
    GeminiProvider,
    OpenAICompatibleProvider,
)
from app.services.llm.ollama_provider import OllamaProvider


def create_llm_provider(
    settings: Settings,
    transport: httpx.AsyncBaseTransport | None = None,
) -> BaseLLMProvider:
    """Memilih dan menginisialisasi provider LLM (Ollama lokal atau API cloud)."""
    provider = settings.llm_provider.lower().strip()

    if provider == "ollama":
        return OllamaProvider(
            base_url=settings.ollama_base_url,
            model=settings.llm_model,
            timeout_seconds=settings.llm_timeout_seconds,
            transport=transport,
        )

    if provider == "openai":
        return OpenAICompatibleProvider(
            base_url=settings.cloud_llm_base_url,
            api_key=settings.cloud_llm_api_key,
            model=settings.llm_model,
            timeout_seconds=settings.llm_timeout_seconds,
            transport=transport,
        )

    if provider == "gemini":
        gemini_base = "https://generativelanguage.googleapis.com"
        configured_base = settings.cloud_llm_base_url.strip().rstrip("/")
        if (
            "generativelanguage.googleapis.com" in configured_base
            or "aiplatform.googleapis.com" in configured_base
        ):
            gemini_base = configured_base

        return GeminiProvider(
            api_key=settings.cloud_llm_api_key,
            model=settings.llm_model,
            base_url=gemini_base,
            timeout_seconds=settings.llm_timeout_seconds,
            transport=transport,
        )

    raise ConfigurationError(f"Provider LLM tidak dikenali: {settings.llm_provider!r}")
