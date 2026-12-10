"use client";

import Hls from "hls.js";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, RefreshCw, VideoOff } from "lucide-react";
import {
  fetchCameraStatusClient,
  getCameraHlsStreamUrl,
  negotiateCameraWebRTC,
} from "@/lib/api";

interface CameraTarget {
  id: string;
  name: string;
  stream: string;
}

interface HeroFieldCameraProps {
  targets: CameraTarget[];
}

type FeedState = "checking" | "connecting" | "live" | "offline";

async function waitForIce(pc: RTCPeerConnection, timeoutMs = 1200): Promise<void> {
  if (pc.iceGatheringState === "complete") return;
  await new Promise<void>((resolve) => {
    const timer = window.setTimeout(() => {
      pc.removeEventListener("icegatheringstatechange", onChange);
      resolve();
    }, timeoutMs);
    function onChange() {
      if (pc.iceGatheringState === "complete") {
        window.clearTimeout(timer);
        pc.removeEventListener("icegatheringstatechange", onChange);
        resolve();
      }
    }
    pc.addEventListener("icegatheringstatechange", onChange);
  });
}

export function HeroFieldCamera({ targets }: HeroFieldCameraProps) {
  const safeTargets =
    targets.length > 0
      ? targets
      : [{ id: "gh1", name: "Green House 1", stream: "gh1" }];

  const [selectedId, setSelectedId] = useState<string>(safeTargets[0].id);
  const [feedState, setFeedState] = useState<FeedState>("checking");
  const [statusNote, setStatusNote] = useState<string>(
    "Memeriksa ketersediaan kamera..."
  );
  const [retryCount, setRetryCount] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const cleanup = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
      videoRef.current.removeAttribute("src");
      videoRef.current.load();
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const startHls = () => {
      const video = videoRef.current;
      if (!video || cancelled) return;
      cleanup();
      const hlsUrl = getCameraHlsStreamUrl(selectedId);

      if (Hls.isSupported()) {
        const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
        hlsRef.current = hls;
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (cancelled) return;
          setFeedState("live");
          void video.play().catch(() => {});
        });
        hls.on(Hls.Events.ERROR, (_e, data) => {
          if (cancelled || !data.fatal) return;
          cleanup();
          setFeedState("offline");
          setStatusNote("Siaran kamera greenhouse belum aktif saat ini.");
        });
        hls.loadSource(hlsUrl);
        hls.attachMedia(video);
        return;
      }

      if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = hlsUrl;
        video.onloadedmetadata = () => {
          if (cancelled) return;
          setFeedState("live");
          void video.play().catch(() => {});
        };
        video.onerror = () => {
          if (cancelled) return;
          setFeedState("offline");
          setStatusNote("Siaran kamera greenhouse belum aktif saat ini.");
        };
        return;
      }

      setFeedState("offline");
      setStatusNote("Browser tidak mendukung pemutaran video langsung.");
    };

    const connectCamera = async () => {
      setFeedState("checking");
      setStatusNote("Memeriksa sambungan kamera...");
      cleanup();

      try {
        const status = await fetchCameraStatusClient(selectedId);
        if (cancelled) return;
        if (!status.online) {
          setFeedState("offline");
          setStatusNote(status.detail);
          return;
        }
      } catch {
        if (cancelled) return;
        setFeedState("offline");
        setStatusNote("Layanan kamera sedang tidak dapat dijangkau.");
        return;
      }

      if (typeof RTCPeerConnection === "undefined") {
        startHls();
        return;
      }

      setFeedState("connecting");
      const video = videoRef.current;
      if (!video) return;

      const pc = new RTCPeerConnection({ iceServers: [] });
      pcRef.current = pc;
      pc.addTransceiver("video", { direction: "recvonly" });
      pc.addTransceiver("audio", { direction: "recvonly" });

      let receivedTrack = false;
      const fallbackTimer = window.setTimeout(() => {
        if (!cancelled && !receivedTrack) {
          startHls();
        }
      }, 5000);

      pc.ontrack = (event) => {
        if (cancelled) return;
        receivedTrack = true;
        window.clearTimeout(fallbackTimer);
        video.srcObject =
          event.streams && event.streams[0]
            ? event.streams[0]
            : new MediaStream([event.track]);
        setFeedState("live");
        void video.play().catch(() => {});
      };

      pc.onconnectionstatechange = () => {
        if (!cancelled && pc.connectionState === "failed") {
          window.clearTimeout(fallbackTimer);
          startHls();
        }
      };

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await waitForIce(pc);
        if (cancelled || !pc.localDescription?.sdp) {
          window.clearTimeout(fallbackTimer);
          return;
        }
        const answer = await negotiateCameraWebRTC(
          selectedId,
          pc.localDescription.sdp
        );
        if (cancelled) {
          window.clearTimeout(fallbackTimer);
          return;
        }
        await pc.setRemoteDescription({ type: "answer", sdp: answer.sdp });
      } catch {
        window.clearTimeout(fallbackTimer);
        if (!cancelled) {
          startHls();
        }
      }
    };

    void connectCamera();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [selectedId, retryCount, cleanup]);

  const activeTarget =
    safeTargets.find((t) => t.id === selectedId) ?? safeTargets[0];

  return (
    <div className="bingkai-lapangan min-w-0 overflow-hidden">
      {/* Pemilih kamera greenhouse (target sentuh >= 44px) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-garis-halus px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          {feedState === "live" ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-status-bahaya-border bg-status-bahaya-bg px-2 py-0.5 text-[11px] font-bold tracking-wide text-status-bahaya">
              <span className="h-2 w-2 rounded-full bg-[#B5482F]" aria-hidden="true" />
              LIVE
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-status-offline-border bg-status-offline-bg px-2 py-0.5 text-[11px] font-semibold text-status-offline">
              <span className="h-2 w-2 rounded-full bg-status-offline" aria-hidden="true" />
              Kamera
            </span>
          )}
          <span className="truncate text-xs font-semibold text-tinta">
            {activeTarget.name}
          </span>
        </div>

        <div
          role="group"
          aria-label="Pilih kamera greenhouse"
          className="flex shrink-0 items-center gap-1"
        >
          {safeTargets.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              aria-label={`Lihat kamera ${item.name}`}
              aria-pressed={item.id === selectedId}
              className={`min-h-sentuh min-w-sentuh rounded-lg px-2.5 text-xs font-semibold transition-colors duration-halus ${
                item.id === selectedId
                  ? "bg-daun text-[#F6F1E7]"
                  : "border border-garis bg-kertas text-tinta-sekunder hover:border-daun hover:text-tinta"
              }`}
            >
              GH{idx + 1}
            </button>
          ))}
        </div>
      </div>

      {/* Area Frame 16:9 */}
      <div className="relative aspect-video w-full bg-catatan">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          controls
          className={`h-full w-full object-cover ${
            feedState === "live" ? "block" : "hidden"
          }`}
        />

        {feedState === "checking" || feedState === "connecting" ? (
          <div
            aria-label="Memuat pratinjau kamera"
            className="flex h-full w-full flex-col justify-between p-4"
          >
            <div className="flex items-center justify-between">
              <div className="h-4 w-24 animate-pulse rounded bg-garis" />
              <div className="h-4 w-16 animate-pulse rounded bg-garis" />
            </div>
            <div className="space-y-2">
              <div className="h-3 w-48 animate-pulse rounded bg-garis" />
              <div className="h-3 w-32 animate-pulse rounded bg-garis" />
            </div>
          </div>
        ) : null}

        {feedState === "offline" && (
          <div className="flex h-full w-full flex-col items-start justify-between p-5 text-left">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-garis bg-kartu text-tinta-sekunder">
              <VideoOff className="h-5 w-5" aria-hidden="true" />
            </div>

            <div className="space-y-2">
              <p className="font-serif text-base font-semibold text-tinta">
                Kamera {activeTarget.name} belum aktif
              </p>
              <p className="text-xs leading-relaxed text-tinta-sekunder">
                {statusNote}
              </p>
              <button
                type="button"
                onClick={() => setRetryCount((n) => n + 1)}
                className="inline-flex min-h-sentuh items-center gap-2 rounded-lg border border-garis bg-kartu px-3.5 py-2 text-xs font-semibold text-tinta transition-colors duration-halus hover:border-daun hover:text-daun-teks"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Coba Muat Ulang
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Catatan kaki frame kamera */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-garis-halus px-3.5 py-2">
        <span className="text-xs text-tinta-redam">
          Siaran langsung greenhouse
        </span>
        <Link
          href={`/greenhouse/${activeTarget.id}`}
          className="inline-flex min-h-sentuh items-center gap-1.5 px-1 text-xs font-semibold text-daun-teks transition-colors duration-halus hover:underline"
        >
          Detail {activeTarget.name}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
