import { NextResponse } from "next/server";
import { getServerBackendBaseUrl } from "@/lib/api";

const SAFE_GH_ID = /^[a-zA-Z0-9_-]{1,32}$/;
const ALLOWED_HLS_ASSETS = new Set([
  "stream.m3u8",
  "playlist.m3u8",
  "segment.ts",
  "init.mp4",
  "segment.m4s",
]);

function resolveGetUpstreamPath(segments: string[], search: string): string | null {
  if (segments.length === 1 && segments[0] === "health") {
    return "/api/health";
  }
  if (segments.length === 1 && segments[0] === "greenhouses") {
    return "/api/greenhouses";
  }
  if (
    segments.length === 2 &&
    segments[0] === "greenhouses" &&
    SAFE_GH_ID.test(segments[1])
  ) {
    return `/api/greenhouses/${encodeURIComponent(segments[1])}`;
  }
  if (
    segments.length === 3 &&
    segments[0] === "cameras" &&
    SAFE_GH_ID.test(segments[1]) &&
    (segments[2] === "status" || segments[2] === "snapshot")
  ) {
    return `/api/cameras/${encodeURIComponent(segments[1])}/${segments[2]}`;
  }
  if (
    segments.length === 4 &&
    segments[0] === "cameras" &&
    SAFE_GH_ID.test(segments[1]) &&
    segments[2] === "hls" &&
    ALLOWED_HLS_ASSETS.has(segments[3])
  ) {
    const querySuffix = search || "";
    return `/api/cameras/${encodeURIComponent(segments[1])}/hls/${segments[3]}${querySuffix}`;
  }
  return null;
}

/**
 * Proxy sisi server ke backend FastAPI.
 * Membatasi rute hanya pada endpoint baca (sensor, kamera HLS/snapshot, status)
 * serta negosiasi SDP WebRTC tanpa membocorkan host internal maupun token.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
): Promise<Response> {
  const { path } = await context.params;
  const segments = path ?? [];
  const url = new URL(request.url);
  const targetPath = resolveGetUpstreamPath(segments, url.search);

  if (!targetPath) {
    return NextResponse.json(
      { detail: "Endpoint tidak tersedia pada portal pengunjung." },
      { status: 404 }
    );
  }

  try {
    const upstream = await fetch(`${getServerBackendBaseUrl()}${targetPath}`, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    const contentType = upstream.headers.get("content-type") ?? "application/octet-stream";

    // Untuk media kamera (HLS manifest/segmen atau gambar JPEG), teruskan biner apa adanya
    if (segments[0] === "cameras" && segments[2] !== "status") {
      const buffer = await upstream.arrayBuffer();
      return new Response(buffer, {
        status: upstream.status,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "no-store",
        },
      });
    }

    if (!contentType.includes("application/json")) {
      return NextResponse.json(
        { detail: "Respons gateway tidak valid." },
        { status: 502 }
      );
    }

    const body = await upstream.json();
    return NextResponse.json(body, { status: upstream.status });
  } catch {
    return NextResponse.json(
      { detail: "Layanan gateway sedang tidak dapat dijangkau." },
      { status: 503 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
): Promise<Response> {
  const { path } = await context.params;
  const segments = path ?? [];

  let upstreamPath: string | null = null;
  let timeoutMs = 8000;

  if (
    segments.length === 3 &&
    segments[0] === "cameras" &&
    SAFE_GH_ID.test(segments[1]) &&
    segments[2] === "webrtc"
  ) {
    upstreamPath = `/api/cameras/${encodeURIComponent(segments[1])}/webrtc`;
  } else if (segments.length === 1 && segments[0] === "chat") {
    upstreamPath = "/api/chat";
    timeoutMs = 35000;
  }

  if (!upstreamPath) {
    return NextResponse.json(
      { detail: "Endpoint POST tidak tersedia pada portal pengunjung." },
      { status: 404 }
    );
  }

  try {
    const payload = await request.json();
    const upstream = await fetch(`${getServerBackendBaseUrl()}${upstreamPath}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const contentType = upstream.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) {
      return NextResponse.json(
        { detail: "Respons gateway tidak valid." },
        { status: 502 }
      );
    }

    const body = await upstream.json();
    return NextResponse.json(body, { status: upstream.status });
  } catch {
    return NextResponse.json(
      { detail: "Layanan gateway sedang tidak dapat dijangkau." },
      { status: 503 }
    );
  }
}
