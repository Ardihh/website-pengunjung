"""Titik masuk aplikasi FastAPI untuk Portal Pengunjung Agrowisata PD Agro Selaparang."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.cameras import router as cameras_router
from app.api.routes.chat import router as chat_router
from app.api.routes.greenhouses import router as greenhouses_router
from app.api.routes.health import router as health_router
from app.api.routes.research_logs import router as research_logs_router
from app.core.config import Settings, configure_logging
from app.services.cache_service import SensorCacheService
from app.services.camera_service import CameraGatewayService
from app.services.chat_service import ChatService
from app.services.guardrails import (
    GuardrailPipeline,
    InputFilterLayer,
    OutputFilterLayer,
    RateLimitLayer,
    ReadOnlyToolLayer,
    SystemPromptLayer,
)
from app.services.ha_client import HAClient
from app.services.llm import BaseLLMProvider, create_llm_provider
from app.services.log_service import ResearchLogService
from app.services.whitelist import EntityWhitelist


def create_app(
    settings: Settings | None = None,
    ha_client: HAClient | None = None,
    whitelist: EntityWhitelist | None = None,
    camera_service: CameraGatewayService | None = None,
    llm_provider: BaseLLMProvider | None = None,
    log_service: ResearchLogService | None = None,
) -> FastAPI:
    """Membuat instance FastAPI dengan dependency injection untuk mempermudah pengujian."""
    active_settings = settings or Settings()
    configure_logging(active_settings)

    active_whitelist = whitelist or EntityWhitelist.from_yaml_file(
        active_settings.resolve_greenhouse_config_path()
    )
    active_ha_client = ha_client or HAClient(
        base_url=active_settings.ha_base_url,
        token=active_settings.ha_token,
        whitelist=active_whitelist,
        timeout_seconds=active_settings.ha_request_timeout_seconds,
    )
    owns_ha_client = ha_client is None
    active_camera_service = camera_service or CameraGatewayService(
        base_url=active_settings.go2rtc_url,
        whitelist=active_whitelist,
        timeout_seconds=active_settings.go2rtc_timeout_seconds,
    )
    owns_camera_service = camera_service is None
    active_llm_provider = llm_provider or create_llm_provider(active_settings)
    owns_llm_provider = llm_provider is None
    cache_service = SensorCacheService(
        whitelist=active_whitelist,
        ha_client=active_ha_client,
        ttl_seconds=active_settings.ha_cache_ttl_seconds,
    )

    protected_secrets = [
        active_settings.ha_token.get_secret_value(),
        active_settings.cloud_llm_api_key.get_secret_value(),
    ]
    protected_literals = [
        *protected_secrets,
        active_settings.ha_base_url,
        active_settings.go2rtc_url,
    ]
    active_log_service = log_service or ResearchLogService(
        db_path=active_settings.resolve_sqlite_db_path(),
        protected_secrets=protected_secrets,
    )
    owns_log_service = log_service is None

    guardrail_pipeline = GuardrailPipeline(
        layers={
            "rate_limiter": RateLimitLayer(
                max_requests_per_minute=active_settings.rate_limit_per_minute
            ),
            "input_filter": InputFilterLayer(
                max_input_length=active_settings.guardrail_max_input_length,
                protected_secrets=protected_secrets,
            ),
            "system_prompt": SystemPromptLayer(),
            "output_filter": OutputFilterLayer(
                protected_literals=protected_literals,
                allowed_entities=active_whitelist.allowed_entities,
            ),
            "readonly_tool": ReadOnlyToolLayer(
                cache_service=cache_service,
                whitelist=active_whitelist,
            ),
        }
    )

    chat_service = ChatService(
        settings=active_settings,
        llm_provider=active_llm_provider,
        pipeline=guardrail_pipeline,
        log_service=active_log_service,
    )

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        application.state.settings = active_settings
        application.state.whitelist = active_whitelist
        application.state.ha_client = active_ha_client
        application.state.camera_service = active_camera_service
        application.state.llm_provider = active_llm_provider
        application.state.log_service = active_log_service
        application.state.guardrail_pipeline = guardrail_pipeline
        application.state.chat_service = chat_service
        application.state.cache_service = cache_service

        await cache_service.start_background_refresh()
        try:
            yield
        finally:
            await cache_service.stop_background_refresh()
            if owns_ha_client:
                await active_ha_client.aclose()
            if owns_camera_service:
                await active_camera_service.aclose()
            if owns_llm_provider:
                await active_llm_provider.aclose()
            if owns_log_service:
                active_log_service.close()

    application = FastAPI(
        title="Portal Pengunjung Agrowisata PD Agro Selaparang - Gateway API",
        description=(
            "API read-only berbasis edge computing untuk menyajikan telemetri sensor "
            "greenhouse hidroponik dan asisten chat dengan guardrail LLM berlapis."
        ),
        version="0.1.0",
        lifespan=lifespan,
        # Nonaktifkan docs interaktif di mode production jika diperlukan; tetap aktif di dev
        docs_url="/docs" if active_settings.app_env != "production" else None,
        redoc_url=None,
    )

    # Pembatasan CORS hanya ke domain portal pengunjung (tanpa wildcard dan tanpa kredensial)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=active_settings.get_cors_origins(),
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type"],
    )

    # Set state awal agar tersedia bahkan sebelum lifespan dipicu oleh test tertentu
    application.state.settings = active_settings
    application.state.whitelist = active_whitelist
    application.state.ha_client = active_ha_client
    application.state.camera_service = active_camera_service
    application.state.llm_provider = active_llm_provider
    application.state.log_service = active_log_service
    application.state.guardrail_pipeline = guardrail_pipeline
    application.state.chat_service = chat_service
    application.state.cache_service = cache_service

    application.include_router(health_router)
    application.include_router(greenhouses_router)
    application.include_router(cameras_router)
    application.include_router(chat_router)
    application.include_router(research_logs_router)

    return application


app = create_app()
