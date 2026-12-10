"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Clock,
  MapPin,
  RefreshCw,
} from "lucide-react";
import { HeroFieldCamera } from "@/components/HeroFieldCamera";
import { SensorIcon } from "@/components/SensorIcon";
import { StatusBadge } from "@/components/StatusBadge";
import { fetchGreenhousesClient } from "@/lib/api";
import {
  SENSOR_GUIDE_MAP,
  evaluateSensorHealth,
  formatWaktuRelatif,
  formatWaktuWita,
  type SensorStatusLevel,
} from "@/lib/sensor-guide";
import type { SensorRangeMap } from "@/lib/sensor-ranges";
import type { GreenhouseListResponse, SensorReading } from "@/types/greenhouse";

interface GreenhouseOverviewClientProps {
  initialData: GreenhouseListResponse | null;
  initialError: string | null;
  sensorRanges: SensorRangeMap;
}

const STATUS_BADGE_STYLES: Record<SensorStatusLevel, string> = {
  normal:
    "border-status-normal-border bg-status-normal-bg text-status-normal",
  perhatian:
    "border-status-perhatian-border bg-status-perhatian-bg text-status-perhatian",
  bahaya:
    "border-status-bahaya-border bg-status-bahaya-bg text-status-bahaya",
  offline:
    "border-status-offline-border bg-status-offline-bg text-status-offline",
};

const STATUS_DOT_STYLES: Record<SensorStatusLevel, string> = {
  normal: "bg-status-normal",
  perhatian: "bg-status-perhatian",
  bahaya: "bg-status-bahaya",
  offline: "bg-status-offline",
};

function MiniSparkline({ points }: { points: number[] }) {
  if (points.length < 2) {
    return null;
  }

  const width = 96;
  const height = 24;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;

  const coords = points
    .map((value, idx) => {
      const x = (idx / (points.length - 1)) * (width - 4) + 2;
      const y = height - 3 - ((value - min) / span) * (height - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-label="Grafik tren pembacaan sensor terakhir"
      className="text-daun-teks"
    >
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

function splitNumberAndUnit(sensor: SensorReading): {
  mainValue: string;
  unitLabel: string | null;
} {
  if (!sensor.available || sensor.value === null) {
    return { mainValue: "Tidak tersedia", unitLabel: null };
  }
  if (typeof sensor.value === "number") {
    const formattedNumber = new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 2,
    }).format(sensor.value);
    return { mainValue: formattedNumber, unitLabel: sensor.unit };
  }
  return { mainValue: String(sensor.value), unitLabel: sensor.unit };
}

function appendHistoryFromSnapshot(
  prev: Record<string, Record<string, number[]>>,
  snapshot: GreenhouseListResponse | null
): Record<string, Record<string, number[]>> {
  if (!snapshot) return prev;
  const next: Record<string, Record<string, number[]>> = { ...prev };
  for (const gh of snapshot.greenhouses) {
    const ghHist = { ...(next[gh.id] ?? {}) };
    for (const sensor of Object.values(gh.sensors)) {
      if (sensor.available && typeof sensor.value === "number") {
        const series = [...(ghHist[sensor.key] ?? [])];
        if (series[series.length - 1] !== sensor.value || series.length === 0) {
          series.push(sensor.value);
        }
        ghHist[sensor.key] = series.slice(-16);
      }
    }
    next[gh.id] = ghHist;
  }
  return next;
}

function GreenhouseJournalSkeleton() {
  return (
    <div
      aria-label="Memuat catatan sensor greenhouse"
      className="space-y-4"
    >
      {[1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="bingkai-lapangan grid grid-cols-1 overflow-hidden lg:grid-cols-12"
        >
          <div className="space-y-3 border-b border-garis-halus p-5 lg:col-span-4 lg:border-b-0 lg:border-r">
            <div className="h-4 w-24 animate-pulse rounded bg-catatan" />
            <div className="h-7 w-44 animate-pulse rounded bg-catatan" />
            <div className="h-4 w-36 animate-pulse rounded bg-catatan" />
          </div>
          <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 lg:col-span-8">
            {[1, 2, 3, 4].map((cell) => (
              <div
                key={cell}
                className="h-28 animate-pulse rounded-lg border border-garis-halus bg-catatan"
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function GreenhouseOverviewClient({
  initialData,
  initialError,
  sensorRanges,
}: GreenhouseOverviewClientProps) {
  const [data, setData] = useState<GreenhouseListResponse | null>(initialData);
  const [error, setError] = useState<string | null>(initialError);
  const [isRefreshing, setIsRefreshing] = useState(false);
  // Gunakan baseline deterministik saat SSR lalu perbarui di client agar bebas hydration mismatch
  const [nowTick, setNowTick] = useState<number | null>(null);
  const [history, setHistory] = useState<Record<string, Record<string, number[]>>>(
    () => appendHistoryFromSnapshot({}, initialData)
  );

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const fresh = await fetchGreenhousesClient();
      setData(fresh);
      setHistory((prev) => appendHistoryFromSnapshot(prev, fresh));
      setError(null);
      setNowTick(Date.now());
    } catch {
      setError(
        "Pembaruan data otomatis terganggu. Menampilkan catatan terakhir yang tersimpan di cache."
      );
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setNowTick(Date.now());
    const intervalMs = (data?.cache_ttl_seconds ?? 30) * 1000;
    const dataTimer = window.setInterval(() => {
      void handleRefresh();
    }, intervalMs);
    const clockTimer = window.setInterval(() => {
      setNowTick(Date.now());
    }, 15000);

    return () => {
      window.clearInterval(dataTimer);
      window.clearInterval(clockTimer);
    };
  }, [data?.cache_ttl_seconds, handleRefresh]);

  const effectiveNow =
    nowTick ??
    (data?.last_cache_refresh
      ? new Date(data.last_cache_refresh).getTime()
      : 0);

  const greenhouses = data?.greenhouses ?? [];
  const onlineCount = greenhouses.filter((gh) => gh.online).length;
  const cameraTargets = greenhouses.map((gh) => ({
    id: gh.id,
    name: gh.name,
    stream: gh.camera_stream,
  }));

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-6 sm:px-6 sm:py-10">
      {/* HERO: Judul rata kiri + Kamera Live Greenhouse */}
      <section className="grid grid-cols-1 items-start gap-8 border-b border-garis pb-9 lg:grid-cols-12">
        <div className="min-w-0 space-y-5 text-left lg:col-span-7">
          <div className="inline-flex items-center gap-2 border-l-2 border-matahari pl-3 text-xs font-semibold uppercase tracking-wider text-tanah-teks">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>PD Agro Selaparang, Lombok Timur</span>
          </div>

          <h1 className="font-serif text-[1.85rem] font-semibold leading-[1.15] text-tinta sm:text-4xl lg:text-[2.65rem]">
            Buku Lapangan Greenhouse Hidroponik
          </h1>

          <p className="max-w-xl text-sm leading-relaxed text-tinta-sekunder sm:text-base">
            Catatan kondisi air nutrisi dan siaran langsung dari tiga unit
            greenhouse hidroponik kami. Halaman ini terbuka untuk pengunjung wisata
            edukasi dan bersifat baca-saja agar sistem kendali kebun tetap terjaga.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/edukasi"
              className="inline-flex min-h-sentuh items-center gap-2 rounded-lg bg-daun px-4 py-2.5 text-sm font-semibold text-[#F6F1E7] transition-colors duration-halus hover:bg-daun-hover"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Panduan Hidroponik
            </Link>

            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={isRefreshing}
              className="inline-flex min-h-sentuh items-center gap-2 rounded-lg border border-garis bg-kartu px-4 py-2.5 text-sm font-semibold text-tinta transition-colors duration-halus hover:border-daun hover:text-daun-teks disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              {isRefreshing ? "Menyegarkan..." : "Segarkan Catatan"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-tinta-redam">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-daun-teks" aria-hidden="true" />
              Sinkronisasi terakhir:{" "}
              <strong
                title={formatWaktuWita(data?.last_cache_refresh ?? null)}
                className="font-semibold text-tinta-sekunder"
              >
                {formatWaktuRelatif(data?.last_cache_refresh ?? null, effectiveNow)}
              </strong>
            </span>
            <span>
              {data
                ? `${onlineCount} dari ${data.total} greenhouse aktif`
                : "Menunggu sambungan gateway"}
            </span>
          </div>
        </div>

        <div className="min-w-0 lg:col-span-5">
          <HeroFieldCamera targets={cameraTargets} />
        </div>
      </section>

      {/* DAFTAR 3 GREENHOUSE: Tata letak lembar catatan lapangan */}
      <section aria-labelledby="judul-daftar-greenhouse" className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1 text-left">
            <h2
              id="judul-daftar-greenhouse"
              className="font-serif text-2xl font-semibold text-tinta sm:text-[1.75rem]"
            >
              Catatan Kondisi 3 Greenhouse
            </h2>
            <p className="text-xs text-tinta-sekunder sm:text-sm">
              Setiap bacaan sensor dievaluasi terhadap standar budidaya di konfigurasi kebun.
            </p>
          </div>

          {/* Keterangan status eksplisit (tidak mengandalkan warna saja) */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-status-normal-border bg-status-normal-bg px-2.5 py-1 font-medium text-status-normal">
              <span className="h-2 w-2 rounded-full bg-status-normal" aria-hidden="true" />
              Normal
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-status-perhatian-border bg-status-perhatian-bg px-2.5 py-1 font-medium text-status-perhatian">
              <span className="h-2 w-2 rounded-full bg-status-perhatian" aria-hidden="true" />
              Perlu perhatian
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-status-bahaya-border bg-status-bahaya-bg px-2.5 py-1 font-medium text-status-bahaya">
              <span className="h-2 w-2 rounded-full bg-status-bahaya" aria-hidden="true" />
              Di luar batas
            </span>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-status-perhatian-border bg-status-perhatian-bg p-4 text-sm text-status-perhatian"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="text-left">{error}</p>
          </div>
        )}

        {isRefreshing && !data ? (
          <GreenhouseJournalSkeleton />
        ) : greenhouses.length === 0 ? (
          <div className="bingkai-lapangan p-6 text-left">
            <p className="font-serif text-lg font-semibold text-tinta">
              Catatan sensor belum tersedia
            </p>
            <p className="mt-1 text-sm text-tinta-sekunder">
              Layanan gateway sensor sedang offline atau belum mengirim data greenhouse.
              Coba tekan tombol &ldquo;Segarkan Catatan&rdquo; beberapa saat lagi.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {greenhouses.map((gh, index) => {
              const sensorList = Object.values(gh.sensors);
              const ghHistory = history[gh.id] ?? {};
              const unitCode = `BLOK ${String(index + 1).padStart(2, "0")}`;

              return (
                <article
                  key={gh.id}
                  className="bingkai-lapangan grid grid-cols-1 overflow-hidden transition-colors duration-halus hover:border-daun lg:grid-cols-12"
                >
                  {/* Kolom identitas greenhouse */}
                  <div className="flex min-w-0 flex-col justify-between gap-4 border-b border-garis-halus p-5 text-left lg:col-span-4 lg:border-b-0 lg:border-r">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-widest text-tanah-teks">
                          {unitCode}
                        </span>
                        <StatusBadge online={gh.online} />
                      </div>

                      <div>
                        <h3 className="font-serif text-xl font-semibold text-tinta sm:text-2xl">
                          {gh.name}
                        </h3>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-tinta-sekunder">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-tanah-teks" aria-hidden="true" />
                          <span>{gh.location}</span>
                        </p>
                      </div>

                      <p
                        title={formatWaktuWita(gh.last_updated)}
                        className="flex items-center gap-1.5 text-xs text-tinta-redam"
                      >
                        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Update sensor: {formatWaktuRelatif(gh.last_updated, effectiveNow)}
                        </span>
                      </p>
                    </div>

                    <Link
                      href={`/greenhouse/${gh.id}`}
                      className="inline-flex min-h-sentuh w-full items-center justify-between rounded-lg border border-garis bg-kertas px-4 py-2.5 text-sm font-semibold text-tinta transition-colors duration-halus hover:border-daun hover:bg-daun hover:text-[#F6F1E7]"
                    >
                      <span>Buka Detail &amp; Kamera</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>

                  {/* Kolom 4 Kartu Sensor */}
                  <div className="grid min-w-0 grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:col-span-8">
                    {sensorList.map((sensor) => {
                      const evalResult = evaluateSensorHealth(
                        sensor.key,
                        sensor,
                        sensorRanges
                      );
                      const guide = SENSOR_GUIDE_MAP[sensor.key];
                      const { mainValue, unitLabel } = splitNumberAndUnit(sensor);
                      const points = ghHistory[sensor.key] ?? [];

                      return (
                        <div
                          key={sensor.key}
                          className="flex flex-col justify-between gap-2.5 rounded-lg border border-garis-halus bg-kertas p-3.5 text-left"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-tinta-sekunder">
                              <SensorIcon
                                sensorKey={sensor.key}
                                className="h-4 w-4 shrink-0 text-daun-teks"
                              />
                              <span>{guide?.title ?? sensor.label}</span>
                            </span>

                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                STATUS_BADGE_STYLES[evalResult.level]
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  STATUS_DOT_STYLES[evalResult.level]
                                }`}
                                aria-hidden="true"
                              />
                              {evalResult.label}
                            </span>
                          </div>

                          <div className="flex items-end justify-between gap-2">
                            <p className="flex items-baseline gap-1.5">
                              <span
                                className={`angka-sensor font-serif font-semibold leading-none ${
                                  sensor.available
                                    ? "text-3xl text-tinta"
                                    : "text-base text-tinta-redam"
                                }`}
                              >
                                {mainValue}
                              </span>
                              {unitLabel && sensor.available && (
                                <span className="text-xs font-medium text-tinta-redam">
                                  {unitLabel}
                                </span>
                              )}
                            </p>

                            <MiniSparkline points={points} />
                          </div>

                          <div className="space-y-1 border-t border-garis-halus pt-2">
                            <p className="text-xs leading-snug text-tinta-sekunder">
                              {guide?.shortMeaning ??
                                "Parameter pemantauan air greenhouse."}
                            </p>
                            <p
                              title={formatWaktuWita(sensor.last_updated)}
                              className="text-[11px] text-tinta-redam"
                            >
                              {formatWaktuRelatif(sensor.last_updated, effectiveNow)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* CATATAN EDITORIAL BACA-SAJA (Layout 2 kolom berbatas garis tipis) */}
      <section className="grid grid-cols-1 gap-6 border-t border-garis pt-8 text-left md:grid-cols-12">
        <div className="min-w-0 space-y-2 md:col-span-7">
          <h2 className="font-serif text-lg font-semibold text-tinta">
            Mengapa portal ini hanya bersifat baca-saja?
          </h2>
          <p className="text-sm leading-relaxed text-tinta-sekunder">
            Pompa sirkulasi, katup irigasi, dan blower di setiap greenhouse dikendalikan
            terpisah oleh petugas kebun melalui jaringan internal. Pengunjung dapat
            memantau pembacaan sensor terbaru serta kamera live secara aman tanpa risiko
            mengubah pengaturan tanaman.
          </p>
        </div>

        <div className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-garis-halus bg-catatan p-5 md:col-span-5">
          <div className="space-y-1">
            <h3 className="font-serif text-base font-semibold text-tinta">
              Ingin memahami arti angka pH dan TDS?
            </h3>
            <p className="text-xs leading-relaxed text-tinta-sekunder">
              Baca panduan singkat kami atau klik salah satu greenhouse di atas untuk
              melihat penjelasan lengkap tiap parameter.
            </p>
          </div>
          <Link
            href="/edukasi"
            className="inline-flex min-h-sentuh items-center gap-2 self-start rounded-lg border border-garis bg-kartu px-3.5 py-2 text-xs font-semibold text-tinta transition-colors duration-halus hover:border-daun hover:text-daun-teks"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Buka Halaman Edukasi
          </Link>
        </div>
      </section>
    </div>
  );
}
