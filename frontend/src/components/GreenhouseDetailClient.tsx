"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Clock,
  Info,
  MapPin,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { LiveCameraPlayer } from "@/components/LiveCameraPlayer";
import { SensorIcon } from "@/components/SensorIcon";
import { StatusBadge } from "@/components/StatusBadge";
import { fetchGreenhouseDetailClient } from "@/lib/api";
import {
  SENSOR_GUIDE_MAP,
  evaluateSensorHealth,
  formatWaktuWita,
} from "@/lib/sensor-guide";
import type { GreenhouseStatus } from "@/types/greenhouse";

interface GreenhouseDetailClientProps {
  initialGreenhouse: GreenhouseStatus;
  siblingGreenhouses: Array<{ id: string; name: string }>;
  cacheTtlSeconds: number;
}

const HEALTH_BADGE_STYLE = {
  ideal: "border-batas bg-latar-aksen text-primer-teks",
  perhatian: "border-amber-200 bg-amber-100 text-amber-800",
  offline: "border-slate-200 bg-slate-100 text-slate-600",
} as const;

export function GreenhouseDetailClient({
  initialGreenhouse,
  siblingGreenhouses,
  cacheTtlSeconds,
}: GreenhouseDetailClientProps) {
  const [gh, setGh] = useState<GreenhouseStatus>(initialGreenhouse);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const updated = await fetchGreenhouseDetailClient(gh.id);
      setGh(updated);
      setError(null);
    } catch {
      setError(
        "Gagal menyegarkan data terbaru. Menampilkan pembacaan sensor terakhir."
      );
    } finally {
      setIsRefreshing(false);
    }
  }, [gh.id]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void handleRefresh();
    }, cacheTtlSeconds * 1000);
    return () => window.clearInterval(timer);
  }, [cacheTtlSeconds, handleRefresh]);

  const sensors = Object.values(gh.sensors);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Navigasi Kembali & Pilihan Cepat Greenhouse */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-batas bg-white px-3.5 py-2 text-xs font-semibold text-primer-teks shadow-sm transition-colors hover:bg-primer-lembut"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Kembali ke Beranda
        </Link>

        {siblingGreenhouses.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {siblingGreenhouses.map((item) => (
              <Link
                key={item.id}
                href={`/greenhouse/${item.id}`}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  item.id === gh.id
                    ? "bg-primer text-white shadow-sm"
                    : "border border-batas bg-white text-primer-teks hover:bg-primer-lembut"
                }`}
              >
                {item.name}
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Header Identitas Greenhouse */}
      <section className="rounded-3xl border border-batas bg-white p-5 shadow-kartu sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-extrabold tracking-tight text-teks sm:text-3xl">
                {gh.name}
              </h1>
              <StatusBadge online={gh.online} />
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-primer-teks">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-primer-teks" aria-hidden="true" />
                {gh.location}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-primer-teks" aria-hidden="true" />
                Update sensor: {formatWaktuWita(gh.last_updated)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={isRefreshing}
            className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-batas bg-primer-lembut px-4 py-2.5 text-xs font-semibold text-primer-teks transition-colors hover:bg-latar-aksen disabled:opacity-60 sm:self-auto"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {isRefreshing ? "Menyegarkan..." : "Segarkan Sensor"}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <p>{error}</p>
          </div>
        )}
      </section>

      {/* Kamera Live go2rtc (WebRTC dengan fallback otomatis HLS & Snapshot) */}
      <LiveCameraPlayer
        ghId={gh.id}
        ghName={gh.name}
        streamName={gh.camera_stream}
      />

      {/* Sensor & Penjelasan Arti Nilai */}
      <section aria-labelledby="judul-sensor-detail" className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="judul-sensor-detail"
              className="text-lg font-bold text-teks sm:text-xl"
            >
              Pembacaan Sensor &amp; Arti Nilai
            </h2>
            <p className="text-xs text-teks-sekunder sm:text-sm">
              Penjelasan parameter kualitas air dan nutrisi agar pengunjung mudah memahami kondisi tanaman.
            </p>
          </div>
          <Link
            href="/edukasi"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primer-teks underline decoration-kebun-300 hover:text-teks"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Buka Halaman Edukasi Lengkap
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {sensors.map((sensor) => {
            const health = evaluateSensorHealth(sensor.key, sensor);
            const guide = SENSOR_GUIDE_MAP[sensor.key];

            return (
              <article
                key={sensor.key}
                className="flex flex-col justify-between rounded-2xl border border-batas bg-white p-5 shadow-kartu"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-latar-aksen text-primer-teks">
                        <SensorIcon sensorKey={sensor.key} className="h-5 w-5" />
                      </span>
                      <div>
                        <h3 className="text-base font-bold text-teks">
                          {guide?.title ?? sensor.label}
                        </h3>
                        {guide && (
                          <p className="text-xs font-medium text-teks-sekunder">
                            Rentang ideal: {guide.idealRangeLabel}
                          </p>
                        )}
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${HEALTH_BADGE_STYLE[health.tone]}`}
                    >
                      {health.label}
                    </span>
                  </div>

                  <div className="mt-4 rounded-xl bg-primer-lembut px-4 py-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-teks-sekunder">
                      Nilai Saat Ini
                    </p>
                    <p
                      className={`mt-0.5 text-2xl font-extrabold tracking-tight ${
                        sensor.available
                          ? "text-teks"
                          : "text-lg font-semibold text-slate-400"
                      }`}
                    >
                      {sensor.formatted_value}
                    </p>
                  </div>

                  {guide ? (
                    <div className="mt-4 space-y-2.5 text-xs leading-relaxed text-primer-teks sm:text-sm">
                      <p>
                        <span className="font-bold text-teks">
                          Apa artinya?{" "}
                        </span>
                        {guide.detailedExplanation}
                      </p>
                      <div className="flex items-start gap-2 rounded-xl border border-batas-halus bg-hangat-lembut p-3 text-xs text-primer-teks">
                        <Info
                          className="mt-0.5 h-4 w-4 shrink-0 text-primer-teks"
                          aria-hidden="true"
                        />
                        <p>{guide.tipPengunjung}</p>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-4 text-xs text-teks-sekunder">
                      Sensor tambahan yang dipantau dari sistem greenhouse.
                    </p>
                  )}
                </div>

                <p className="mt-4 border-t border-batas-halus pt-3 text-[11px] text-teks-sekunder">
                  Pembaruan sensor: {formatWaktuWita(sensor.last_updated)}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {/* Catatan Keamanan Read-Only */}
      <section className="flex items-start gap-3 rounded-2xl border border-batas bg-white p-4 text-xs leading-relaxed text-primer-teks shadow-sm sm:text-sm">
        <ShieldCheck
          className="mt-0.5 h-5 w-5 shrink-0 text-primer-teks"
          aria-hidden="true"
        />
        <p>
          <span className="font-bold text-teks">
            Informasi Keamanan Sistem IoT:
          </span>{" "}
          Halaman ini bersifat baca-saja (<em>read-only</em>) dan mengambil data dari cache
          gateway setiap {cacheTtlSeconds} detik. Tidak ada tombol atau akses publik untuk
          mengubah pompa, katup nutrisi, maupun perangkat kebun lainnya.
        </p>
      </section>
    </div>
  );
}
