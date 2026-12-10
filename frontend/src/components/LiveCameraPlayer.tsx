"use client";

import Hls from "hls.js";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Loader2,
  Radio,
  RefreshCw,
  Video,
  VideoOff,
} from "lucide-react";
import {
  fetchCameraStatusClient,
  getCameraHlsStreamUrl,
  getCameraSnapshotUrl,
  negotiateCameraWebRTC,
} from "@/lib/api";
import type { CameraStatusResponse } from "@/types/greenhouse";

interface LiveCameraPlayerProps {
  ghId: string;
  ghName: string;
  streamName: string;
}

type StreamPreference = "auto" | "hls" | "snapshot";
type ConnectionState =
  | "checking"
  | "connecting"
  | "webrtc"
  | "hls"
  | "snapshot"
  | "offline"
  | "error";

async function waitForIceGathering(
  pc: RTCPeerConnection,
  timeoutMs = 1200
): Promise<void> {
  if (pc.iceGatheringState === "complete") {
    return;
  }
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

export function LiveCameraPlayer({
  ghId,
  ghName,
  streamName,
}: LiveCameraPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [preference, setPreference] = useState<StreamPreference>("auto");
  const [connState, setConnState] = useState<ConnectionState>("checking");
  const [statusInfo, setStatusInfo] = useState<CameraStatusResponse | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>(
    "Memeriksa ketersediaan kamera..."
  );
  const [snapshotTick, setSnapshotTick] = useState<number>(() => Date.now());
  const [snapshotError, setSnapshotError] = useState<boolean>(false);
  const [retryCounter, setRetryCounter] = useState<number>(0);

  const cleanupMedia = useCallback(() => {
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

    const startHls = (isFallback: boolean) => {
      const video = videoRef.current;
      if (!video || cancelled) {
        return;
      }

      cleanupMedia();
      setConnState("connecting");
      setStatusMessage(
        isFallback
          ? "WebRTC tidak tersedia di jaringan ini, beralih ke HLS..."
          : "Menghubungkan stream HLS..."
      );

      const hlsUrl = getCameraHlsStreamUrl(ghId);

      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
          backBufferLength: 10,
        });
        hlsRef.current = hls;

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (cancelled) return;
          setConnState("hls");
          setStatusMessage("Terhubung melalui HLS");
          void video.play().catch(() => {
            // Abaikan jika browser menahan autoplay; kontrol tetap tersedia
          });
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (cancelled || !data.fatal) return;
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
            return;
          }
          hls.destroy();
          hlsRef.current = null;
          setConnState("error");
          setStatusMessage(
            "Stream video belum tersedia. Anda dapat mencoba mode Snapshot atau menyegarkan ulang."
          );
        });

        hls.loadSource(hlsUrl);
        hls.attachMedia(video);
        return;
      }

      if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = hlsUrl;
        video.onloadedmetadata = () => {
          if (cancelled) return;
          setConnState("hls");
          setStatusMessage("Terhubung melalui HLS");
          void video.play().catch(() => {});
        };
        video.onerror = () => {
          if (cancelled) return;
          setConnState("error");
          setStatusMessage("Stream HLS gagal dimuat.");
        };
        return;
      }

      setConnState("error");
      setStatusMessage("Browser ini tidak mendukung pemutar video HLS.");
    };

    const startWebRtc = async () => {
      const video = videoRef.current;
      if (!video || cancelled) return;

      if (typeof RTCPeerConnection === "undefined") {
        startHls(true);
        return;
      }

      cleanupMedia();
      setConnState("connecting");
      setStatusMessage("Menghubungkan stream WebRTC latensi rendah...");

      const pc = new RTCPeerConnection({ iceServers: [] });
      pcRef.current = pc;

      pc.addTransceiver("video", { direction: "recvonly" });
      pc.addTransceiver("audio", { direction: "recvonly" });

      let receivedTrack = false;
      const fallbackTimer = window.setTimeout(() => {
        if (!cancelled && !receivedTrack) {
          startHls(true);
        }
      }, 6000);

      pc.ontrack = (event) => {
        if (cancelled) return;
        receivedTrack = true;
        window.clearTimeout(fallbackTimer);
        if (event.streams && event.streams[0]) {
          video.srcObject = event.streams[0];
        } else {
          const mediaStream = new MediaStream([event.track]);
          video.srcObject = mediaStream;
        }
        setConnState("webrtc");
        setStatusMessage("Siaran langsung aktif (WebRTC)");
        void video.play().catch(() => {});
      };

      pc.onconnectionstatechange = () => {
        if (cancelled) return;
        if (pc.connectionState === "failed") {
          window.clearTimeout(fallbackTimer);
          startHls(true);
        }
      };

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await waitForIceGathering(pc);

        if (cancelled || !pc.localDescription?.sdp) {
          window.clearTimeout(fallbackTimer);
          return;
        }

        const answer = await negotiateCameraWebRTC(ghId, pc.localDescription.sdp);
        if (cancelled) {
          window.clearTimeout(fallbackTimer);
          return;
        }

        await pc.setRemoteDescription({ type: "answer", sdp: answer.sdp });
      } catch {
        window.clearTimeout(fallbackTimer);
        if (!cancelled) {
          startHls(true);
        }
      }
    };

    const initStream = async () => {
      setConnState("checking");
      setSnapshotError(false);

      if (preference === "snapshot") {
        cleanupMedia();
        setConnState("snapshot");
        setStatusMessage("Mode foto berkala (setiap 5 detik)");
        return;
      }

      try {
        const status = await fetchCameraStatusClient(ghId);
        if (cancelled) return;
        setStatusInfo(status);

        if (!status.online) {
          cleanupMedia();
          setConnState("offline");
          setStatusMessage(status.detail);
          return;
        }
      } catch {
        if (cancelled) return;
        cleanupMedia();
        setConnState("offline");
        setStatusMessage("Layanan kamera sedang tidak dapat dihubungi.");
        return;
      }

      if (preference === "hls") {
        startHls(false);
      } else {
        await startWebRtc();
      }
    };

    void initStream();

    return () => {
      cancelled = true;
      cleanupMedia();
    };
  }, [ghId, preference, retryCounter, cleanupMedia]);

  // Penyegaran berkala khusus mode snapshot
  useEffect(() => {
    if (connState !== "snapshot") return;
    const timer = window.setInterval(() => {
      setSnapshotTick(Date.now());
    }, 5000);
    return () => window.clearInterval(timer);
  }, [connState]);

  const isVideoVisible =
    connState === "webrtc" || connState === "hls" || connState === "connecting";

  return (
    <section aria-labelledby="judul-kamera-live" className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Video className="h-5 w-5 text-kebun-600" aria-hidden="true" />
          <h2 id="judul-kamera-live" className="text-lg font-bold text-kebun-950">
            Kamera Live {ghName}
          </h2>
          <span className="rounded-full bg-kebun-100 px-2.5 py-0.5 text-[11px] font-semibold text-kebun-800">
            {streamName}
          </span>
        </div>

        {/* Pilihan mode pemutaran (WebRTC Otomatis / HLS / Snapshot) */}
        <div
          role="group"
          aria-label="Mode pemutaran kamera"
          className="inline-flex items-center gap-1 self-start rounded-xl border border-kebun-200 bg-white p-1 shadow-sm sm:self-auto"
        >
          {(
            [
              { id: "auto", label: "WebRTC" },
              { id: "hls", label: "HLS" },
              { id: "snapshot", label: "Foto" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPreference(tab.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                preference === tab.id
                  ? "bg-kebun-600 text-white"
                  : "text-kebun-800 hover:bg-kebun-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative aspect-video w-full overflow-hidden rounded-3xl border border-kebun-200 bg-kebun-950 shadow-card">
        {/* Badge status siaran */}
        <div className="pointer-events-none absolute left-3 top-3 z-20 flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold backdrop-blur-md ${
              connState === "webrtc" || connState === "hls"
                ? "bg-kebun-600/90 text-white"
                : connState === "snapshot"
                  ? "bg-white/90 text-kebun-950"
                  : "bg-black/60 text-kebun-100"
            }`}
          >
            {connState === "webrtc" || connState === "hls" ? (
              <>
                <Radio className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
                LIVE • {connState.toUpperCase()}
              </>
            ) : connState === "snapshot" ? (
              <>
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                FOTO BERKALA
              </>
            ) : connState === "checking" || connState === "connecting" ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                MENGHUBUNGKAN
              </>
            ) : (
              <>
                <VideoOff className="h-3.5 w-3.5" aria-hidden="true" />
                OFFLINE
              </>
            )}
          </span>
        </div>

        {/* Elemen video WebRTC / HLS */}
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          controls
          className={`h-full w-full object-cover ${
            isVideoVisible ? "block" : "hidden"
          }`}
        />

        {/* Mode Snapshot JPEG */}
        {connState === "snapshot" && !snapshotError && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={getCameraSnapshotUrl(ghId, snapshotTick)}
            alt={`Snapshot kamera ${ghName}`}
            onError={() => setSnapshotError(true)}
            className="h-full w-full object-cover"
          />
        )}

        {/* Overlay Status Loading / Offline / Error */}
        {(connState === "checking" ||
          connState === "connecting" ||
          connState === "offline" ||
          connState === "error" ||
          (connState === "snapshot" && snapshotError)) && (
          <div
            className={`absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center text-white ${
              connState === "connecting" ? "bg-kebun-950/70 backdrop-blur-sm" : "bg-kebun-950"
            }`}
          >
            {connState === "checking" || connState === "connecting" ? (
              <Loader2
                className="h-8 w-8 animate-spin text-kebun-300"
                aria-hidden="true"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-kebun-200">
                <VideoOff className="h-6 w-6" aria-hidden="true" />
              </div>
            )}

            <p className="mt-3 text-sm font-bold sm:text-base">
              {connState === "snapshot" && snapshotError
                ? "Snapshot kamera belum tersedia"
                : connState === "offline"
                  ? `Kamera ${ghName} Sedang Offline`
                  : connState === "error"
                    ? "Siaran Video Belum Dapat Diputar"
                    : "Menyiapkan Siaran Kamera..."}
            </p>

            <p className="mt-1 max-w-md text-xs leading-relaxed text-kebun-200">
              {connState === "snapshot" && snapshotError
                ? "Pastikan kamera RTSP greenhouse sudah dikonfigurasi di go2rtc."
                : statusMessage}
            </p>

            {(connState === "offline" ||
              connState === "error" ||
              (connState === "snapshot" && snapshotError)) && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setRetryCounter((prev) => prev + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-kebun-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-kebun-500"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Coba Sambungkan Ulang
                </button>
                {preference !== "snapshot" && statusInfo?.go2rtc_reachable && (
                  <button
                    type="button"
                    onClick={() => setPreference("snapshot")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    Coba Mode Foto
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
