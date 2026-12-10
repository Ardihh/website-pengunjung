"""Endpoint chat publik `/api/chat` untuk asisten agrowisata Tanya Kebun."""

from fastapi import APIRouter, HTTPException, Request, status

from app.core.exceptions import LLMProviderError
from app.models.chat import ChatRequest, ChatResponse
from app.services.chat_service import ChatService

router = APIRouter(prefix="/api", tags=["Chat"])


@router.post(
    "/chat",
    response_model=ChatResponse,
    summary="Kirim pertanyaan ke asisten chat Tanya Kebun",
)
async def chat_endpoint(
    request: Request,
    payload: ChatRequest,
) -> ChatResponse:
    """Menerima prompt pengunjung yang divalidasi Pydantic dan meneruskannya ke ChatService."""
    chat_service: ChatService = request.app.state.chat_service
    client_ip = request.client.host if request.client else "unknown"
    try:
        return await chat_service.handle_chat(payload, client_ip=client_ip)
    except LLMProviderError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
