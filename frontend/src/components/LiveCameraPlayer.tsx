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
  onLiveChange?: (isLive: boolean) => void;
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
  onLiveChange,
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
    onLiveChange?.(
      connState === "webrtc" ||
        connState === "hls" ||
        Boolean(statusInfo?.online)
    );
  }, [connState, statusInfo?.online, onLiveChange]);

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
          : "Menghubungkan siaran HLS..."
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
          setStatusMessage("Terhubung melalui siaran HLS");
          void video.play().catch(() => {
            // Biarkan kontrol video tersedia bila autoplay ditahan browser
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
            "Siaran video belum tersedia. Anda dapat mencoba mode Foto atau menyegarkan ulang."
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
          setStatusMessage("Terhubung melalui siaran HLS");
          void video.play().catch(() => {});
        };
        video.onerror = () => {
          if (cancelled) return;
          setConnState("error");
          setStatusMessage("Siaran HLS gagal dimuat.");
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
      setStatusMessage("Menghubungkan siaran langsung latensi rendah...");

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
          video.srcObject = new MediaStream([event.track]);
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

        const answer = await negotiateCameraWebRTC(
          ghId,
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
        setStatusMessage("Mode foto berkala (diperbarui tiap 5 detik)");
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

  // Penyegaran berkala khusus mode snapshot foto
  useEffect(() => {
    if (connState !== "snapshot") return;
    const timer = window.setInterval(() => {
      setSnapshotTick(Date.now());
    }, 5000);
    return () => window.clearInterval(timer);
  }, [connState]);

  const isVideoVisible =
    connState === "webrtc" || connState === "hls" || connState === "connecting";
  const isLivePlaying = connState === "webrtc" || connState === "hls";

  return (
    <section
      aria-labelledby="judul-kamera-live"
      className="rounded-besar bg-latar-kartu p-4 shadow-kartu sm:p-6"
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 text-left">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primer-lembut text-primer-teks">
            <Video className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="judul-kamera-live"
              className="text-lg font-extrabold tracking-tight text-teks sm:text-xl"
            >
              Kamera Live {ghName}
            </h2>
            <p className="text-xs text-teks-sekunder sm:text-sm">
              Lihat suasana tanaman di dalam greenhouse secara langsung.
            </p>
          </div>
        </div>

        {/* Pilihan mode pemutaran (WebRTC / HLS / Foto) */}
        <div
          role="group"
          aria-label="Mode pemutaran kamera"
          className="inline-flex items-center gap-1 self-start rounded-pill bg-latar-lembut p-1 sm:self-auto"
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
              aria-pressed={preference === tab.id}
              className={`inline-flex min-h-sentuh items-center justify-center rounded-pill px-4 text-xs font-bold transition-colors duration-lembut ${
                preference === tab.id
                  ? "bg-primer text-teks-terbalik shadow-kartu"
                  : "text-teks-sekunder hover:text-teks"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative aspect-video w-full overflow-hidden rounded-besar bg-teks">
        {/* Badge status siaran */}
        <div className="pointer-events-none absolute left-3.5 top-3.5 z-20 flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-pill px-3.5 py-1.5 text-xs font-bold shadow-kartu ${
              isLivePlaying
                ? "bg-hangat text-teks"
                : connState === "snapshot"
                  ? "bg-latar-kartu text-teks"
                  : connState === "checking" || connState === "connecting"
                    ? "bg-primer text-teks-terbalik"
                    : "bg-status-offline-bg text-status-offline"
            }`}
          >
            {isLivePlaying ? (
              <>
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                LIVE • {connState.toUpperCase()}
              </>
            ) : connState === "snapshot" ? (
              <>
                <Camera className="h-3.5 w-3.5 text-primer-teks" aria-hidden="true" />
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

        {/* Pemutar Video WebRTC / HLS */}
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
            alt={`Foto terbaru kondisi ${ghName}`}
            onError={() => setSnapshotError(true)}
            className="h-full w-full object-cover"
          />
        )}

        {/* Overlay Loading / Offline / Error */}
        {(connState === "checking" ||
          connState === "connecting" ||
          connState === "offline" ||
          connState === "error" ||
          (connState === "snapshot" && snapshotError)) && (
          <div className="overlay-foto absolute inset-0 z-10 flex flex-col items-center justify-center bg-teks p-6 text-center text-teks-terbalik">
            {connState === "checking" || connState === "connecting" ? (
              <Loader2
                className="h-9 w-9 animate-spin text-latar-lembut"
                aria-hidden="true"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primer-hover text-teks-terbalik">
                <VideoOff className="h-6 w-6" aria-hidden="true" />
              </div>
            )}

            <p className="mt-3 text-sm font-bold text-teks-terbalik sm:text-base">
              {connState === "snapshot" && snapshotError
                ? "Foto kamera belum tersedia"
                : connState === "offline"
                  ? `Kamera ${ghName} Sedang Offline`
                  : connState === "error"
                    ? "Siaran Video Belum Dapat Diputar"
                    : "Menyiapkan Siaran Kamera..."}
            </p>

            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-latar-lembut sm:text-sm">
              {connState === "snapshot" && snapshotError
                ? "Pastikan kamera greenhouse sudah tersambung ke layanan streaming."
                : statusMessage}
            </p>

            {(connState === "offline" ||
              connState === "error" ||
              (connState === "snapshot" && snapshotError)) && (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setRetryCounter((prev) => prev + 1)}
                  className="inline-flex min-h-sentuh items-center gap-2 rounded-pill bg-primer px-5 py-2.5 text-xs font-bold text-teks-terbalik shadow-kartu transition-colors duration-lembut hover:bg-primer-hover"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Coba Sambungkan Ulang
                </button>
                {preference !== "snapshot" && statusInfo?.go2rtc_reachable && (
                  <button
                    type="button"
                    onClick={() => setPreference("snapshot")}
                    className="inline-flex min-h-sentuh items-center gap-2 rounded-pill bg-latar-kartu px-5 py-2.5 text-xs font-bold text-teks shadow-kartu transition-colors duration-lembut hover:bg-latar-lembut"
                  >
                    <Camera className="h-4 w-4 text-primer-teks" aria-hidden="true" />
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
