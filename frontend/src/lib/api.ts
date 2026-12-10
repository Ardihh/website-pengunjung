import type {
  CameraStatusResponse,
  ChatResponse,
  GreenhouseListResponse,
  GreenhouseStatus,
  WebRTCAnswerResponse,
} from "@/types/greenhouse";

/** URL backend internal untuk pemanggilan dari sisi server (SSR / Route Handler). */
export function getServerBackendBaseUrl(): string {
  const internalUrl = process.env.BACKEND_INTERNAL_URL?.trim();
  if (internalUrl) {
    return internalUrl.replace(/\/+$/, "");
  }
  return "http://127.0.0.1:8000";
}

/** Endpoint dasar untuk fetch dari browser (memakai proxy same-origin secara default). */
export function getClientGatewayBaseUrl(): string {
  const publicUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  if (publicUrl) {
    return `${publicUrl.replace(/\/+$/, "")}/api`;
  }
  return "/api/gateway";
}

export interface FetchResult<T> {
  data: T | null;
  error: string | null;
  notFound?: boolean;
}

/** Mengambil ringkasan semua greenhouse dari sisi server Next.js. */
export async function fetchGreenhousesServer(): Promise<
  FetchResult<GreenhouseListResponse>
> {
  try {
    const response = await fetch(
      `${getServerBackendBaseUrl()}/api/greenhouses`,
      {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      }
    );

    if (!response.ok) {
      return {
        data: null,
        error: "Server data sensor belum siap merespons. Silakan coba sesaat lagi.",
      };
    }

    const data = (await response.json()) as GreenhouseListResponse;
    return { data, error: null };
  } catch {
    return {
      data: null,
      error:
        "Tidak dapat terhubung ke gateway data sensor saat ini. Pastikan layanan backend sedang berjalan.",
    };
  }
}

/** Mengambil detail satu greenhouse dari sisi server Next.js. */
export async function fetchGreenhouseDetailServer(
  id: string
): Promise<FetchResult<GreenhouseStatus>> {
  if (!/^[a-zA-Z0-9_-]{1,32}$/.test(id)) {
    return { data: null, error: "ID greenhouse tidak valid.", notFound: true };
  }

  try {
    const response = await fetch(
      `${getServerBackendBaseUrl()}/api/greenhouses/${encodeURIComponent(id)}`,
      {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      }
    );

    if (response.status === 404) {
      return { data: null, error: "Greenhouse tidak ditemukan.", notFound: true };
    }

    if (!response.ok) {
      return {
        data: null,
        error: "Gagal memuat detail greenhouse dari gateway.",
      };
    }

    const data = (await response.json()) as GreenhouseStatus;
    return { data, error: null };
  } catch {
    return {
      data: null,
      error: "Koneksi ke gateway data sensor sedang terganggu.",
    };
  }
}

/** Mengambil daftar greenhouse dari sisi browser untuk penyegaran otomatis berkala. */
export async function fetchGreenhousesClient(): Promise<GreenhouseListResponse> {
  const response = await fetch(`${getClientGatewayBaseUrl()}/greenhouses`, {
    method: "GET",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error("Gagal memperbarui data sensor greenhouse.");
  }
  return (await response.json()) as GreenhouseListResponse;
}

/** Mengambil detail satu greenhouse dari sisi browser untuk penyegaran otomatis. */
export async function fetchGreenhouseDetailClient(
  id: string
): Promise<GreenhouseStatus> {
  const response = await fetch(
    `${getClientGatewayBaseUrl()}/greenhouses/${encodeURIComponent(id)}`,
    {
      method: "GET",
      cache: "no-store",
    }
  );
  if (!response.ok) {
    throw new Error("Gagal memperbarui detail sensor greenhouse.");
  }
  return (await response.json()) as GreenhouseStatus;
}

/** Memeriksa status ketersediaan stream kamera greenhouse dari sisi browser. */
export async function fetchCameraStatusClient(
  ghId: string
): Promise<CameraStatusResponse> {
  const response = await fetch(
    `${getClientGatewayBaseUrl()}/cameras/${encodeURIComponent(ghId)}/status`,
    {
      method: "GET",
      cache: "no-store",
    }
  );
  if (!response.ok) {
    throw new Error("Gagal memeriksa status kamera greenhouse.");
  }
  return (await response.json()) as CameraStatusResponse;
}

/** Mengirim SDP offer WebRTC recvonly dan menerima SDP answer dari proxy backend. */
export async function negotiateCameraWebRTC(
  ghId: string,
  sdpOffer: string
): Promise<WebRTCAnswerResponse> {
  const response = await fetch(
    `${getClientGatewayBaseUrl()}/cameras/${encodeURIComponent(ghId)}/webrtc`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "offer", sdp: sdpOffer }),
    }
  );
  if (!response.ok) {
    throw new Error("Negosiasi WebRTC gagal.");
  }
  return (await response.json()) as WebRTCAnswerResponse;
}

/** Menghasilkan URL playlist HLS yang aman melalui proxy portal. */
export function getCameraHlsStreamUrl(ghId: string): string {
  return `${getClientGatewayBaseUrl()}/cameras/${encodeURIComponent(ghId)}/hls/stream.m3u8`;
}

/** Menghasilkan URL snapshot JPEG terbaru melalui proxy portal. */
export function getCameraSnapshotUrl(ghId: string, cacheBuster?: number): string {
  const base = `${getClientGatewayBaseUrl()}/cameras/${encodeURIComponent(ghId)}/snapshot`;
  return cacheBuster ? `${base}?t=${cacheBuster}` : base;
}

/** Mengirim pertanyaan ke asisten chat Tanya Kebun melalui proxy backend. */
export async function sendChatMessageClient(
  message: string,
  sessionId: string
): Promise<ChatResponse> {
  const response = await fetch(`${getClientGatewayBaseUrl()}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, session_id: sessionId }),
  });

  if (!response.ok) {
    let errorMessage = "Asisten Tanya Kebun sedang tidak dapat merespons saat ini.";
    try {
      const errBody = (await response.json()) as { detail?: string };
      if (errBody.detail) {
        errorMessage = errBody.detail;
      }
    } catch {
      // Gunakan pesan default jika respons gagal bukan JSON
    }
    throw new Error(errorMessage);
  }

  return (await response.json()) as ChatResponse;
}
