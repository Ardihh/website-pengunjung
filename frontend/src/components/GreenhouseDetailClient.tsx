"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  ChevronDown,
  Clock,
  HelpCircle,
  MapPin,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Thermometer,
} from "lucide-react";
import { LiveCameraPlayer } from "@/components/LiveCameraPlayer";
import { PhotoOrPlaceholder } from "@/components/PhotoOrPlaceholder";
import { RevealSection } from "@/components/RevealSection";
import { SensorIcon } from "@/components/SensorIcon";
import { StatusBadge } from "@/components/StatusBadge";
import { fetchGreenhouseDetailClient } from "@/lib/api";
import type { AvailableImagesMap } from "@/lib/images";
import {
  GREENHOUSE_DESCRIPTIONS,
  SENSOR_GUIDE_MAP,
  SENSOR_STATUS_DOT_STYLES,
  SENSOR_STATUS_PILL_STYLES,
  evaluateSensorHealth,
  formatRangeLabel,
  formatWaktuRelatif,
  formatWaktuWita,
  openTanyaKebun,
  resolveGreenhouseImageKey,
} from "@/lib/sensor-guide";
import type { SensorRangeMap, SensorRangeThreshold } from "@/lib/sensor-ranges";
import type { GreenhouseStatus, SensorReading } from "@/types/greenhouse";

interface GreenhouseDetailClientProps {
  initialGreenhouse: GreenhouseStatus;
  siblingGreenhouses: Array<{ id: string; name: string }>;
  cacheTtlSeconds: number;
  sensorRanges: SensorRangeMap;
  availableImages: AvailableImagesMap;
}

function getNumericDisplayParts(reading: SensorReading): {
  main: string;
  unit: string | null;
} {
  if (!reading.available) {
    return { main: "Tidak tersedia", unit: null };
  }
  if (typeof reading.value === "number") {
    const numText = new Intl.NumberFormat("id-ID", {
      maximumFractionDigits: 2,
    }).format(reading.value);
    return { main: numText, unit: reading.unit };
  }
  return { main: reading.formatted_value, unit: null };
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function SuhuAirVisual({
  reading,
  threshold,
}: {
  reading: SensorReading;
  threshold?: SensorRangeThreshold;
}) {
  const { main, unit } = getNumericDisplayParts(reading);

  return (
    <div className="rounded-kartu bg-latar-lembut p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-1.5">
          <span
            className={`angka-sensor font-extrabold tracking-tight ${
              reading.available
                ? "text-4xl text-teks"
                : "text-xl text-teks-sekunder"
            }`}
          >
            {main}
          </span>
          {unit && (
            <span className="text-base font-bold text-teks-sekunder">{unit}</span>
          )}
        </div>
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-primer-lembut text-primer-teks">
          <Thermometer className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2 text-xs font-medium text-teks-sekunder">
        Rentang standar: {formatRangeLabel(threshold, reading.unit)}
      </p>
    </div>
  );
}

function PhScaleVisual({
  reading,
  threshold,
}: {
  reading: SensorReading;
  threshold?: SensorRangeThreshold;
}) {
  const { main, unit } = getNumericDisplayParts(reading);
  const numericVal =
    reading.available && typeof reading.value === "number" ? reading.value : null;

  const markerPct =
    numericVal !== null ? (clampNumber(numericVal, 0, 14) / 14) * 100 : null;

  const hasIdealBounds =
    threshold &&
    threshold.normalMin !== null &&
    threshold.normalMax !== null &&
    threshold.normalMax > threshold.normalMin;

  const idealLeftPct = hasIdealBounds
    ? (clampNumber(threshold.normalMin as number, 0, 14) / 14) * 100
    : 0;
  const idealWidthPct = hasIdealBounds
    ? ((clampNumber(threshold.normalMax as number, 0, 14) -
        clampNumber(threshold.normalMin as number, 0, 14)) /
        14) *
      100
    : 0;

  return (
    <div className="space-y-3 rounded-kartu bg-latar-lembut p-4">
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-1.5">
          <span
            className={`angka-sensor font-extrabold tracking-tight ${
              reading.available
                ? "text-4xl text-teks"
                : "text-xl text-teks-sekunder"
            }`}
          >
            {main}
          </span>
          {unit && (
            <span className="text-base font-bold text-teks-sekunder">{unit}</span>
          )}
        </div>
        <span className="text-xs font-semibold text-teks-sekunder">
          Skala 0 – 14
        </span>
      </div>

      {/* Skala horizontal pH berwarna */}
      <div className="space-y-1.5 pt-1">
        <div
          className="relative h-4 w-full overflow-hidden rounded-pill bg-air-lembut"
          aria-label="Skala pH horizontal dari 0 sampai 14"
        >
          {/* Zona asam di sebelah kiri zona ideal */}
          {hasIdealBounds && idealLeftPct > 0 && (
            <div
              className="absolute inset-y-0 left-0 bg-hangat-lembut"
              style={{ width: `${idealLeftPct}%` }}
            />
          )}

          {/* Zona ideal dari sensor_ranges.yaml */}
          {hasIdealBounds && idealWidthPct > 0 && (
            <div
              className="absolute inset-y-0 bg-primer"
              style={{
                left: `${idealLeftPct}%`,
                width: `${idealWidthPct}%`,
              }}
            />
          )}

          {/* Penanda posisi nilai pH saat ini */}
          {markerPct !== null && (
            <div
              className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-latar-kartu bg-teks shadow-kartu"
              style={{ left: `${clampNumber(markerPct, 3, 97)}%` }}
              title={`Posisi pH saat ini: ${reading.formatted_value}`}
            />
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] font-semibold text-teks-sekunder">
          <span>Asam (0)</span>
          <span className="text-primer-teks">
            Standar: {formatRangeLabel(threshold, null)}
          </span>
          <span>Basa (14)</span>
        </div>
      </div>
    </div>
  );
}

function TdsVisual({
  reading,
  threshold,
}: {
  reading: SensorReading;
  threshold?: SensorRangeThreshold;
}) {
  const { main, unit } = getNumericDisplayParts(reading);

  return (
    <div className="rounded-kartu bg-air-lembut p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-1.5">
          <span
            className={`angka-sensor font-extrabold tracking-tight ${
              reading.available
                ? "text-4xl text-teks"
                : "text-xl text-teks-sekunder"
            }`}
          >
            {main}
          </span>
          {unit && (
            <span className="text-base font-bold text-teks-sekunder">{unit}</span>
          )}
        </div>
        <span className="rounded-pill bg-latar-kartu px-3 py-1 text-xs font-bold text-air-teks shadow-kartu">
          Kadar nutrisi
        </span>
      </div>
      <p className="mt-2 text-xs font-medium text-teks-sekunder">
        Menunjukkan kepekatan nutrisi pupuk cair • Standar:{" "}
        {formatRangeLabel(threshold, reading.unit)}
      </p>
    </div>
  );
}

function LevelTandonVisual({
  reading,
  threshold,
}: {
  reading: SensorReading;
  threshold?: SensorRangeThreshold;
}) {
  const { main, unit } = getNumericDisplayParts(reading);
  const numericVal =
    reading.available && typeof reading.value === "number" ? reading.value : null;
  const isPercentUnit = reading.unit?.trim() === "%";

  let fillPercent = 0;
  let tankCaption = "Data tandon belum tersedia";

  if (numericVal !== null) {
    if (isPercentUnit) {
      fillPercent = clampNumber(numericVal, 0, 100);
      tankCaption = `Kapasitas terisi sekitar ${Math.round(fillPercent)}%`;
    } else {
      const configuredMax = Math.max(
        threshold?.attentionMax ?? 0,
        threshold?.normalMax ?? 0
      );
      if (configuredMax > 0) {
        fillPercent = clampNumber((numericVal / configuredMax) * 100, 8, 100);
        tankCaption = `Terisi sekitar ${Math.round(fillPercent)}% dari batas standar`;
      } else {
        fillPercent = 55;
        tankCaption = "Kedalaman air terukur (satuan meter)";
      }
    }
  }

  return (
    <div className="flex items-center gap-4 rounded-kartu bg-air-lembut p-4">
      {/* Ilustrasi tangki air */}
      <div
        className="relative h-24 w-16 shrink-0 overflow-hidden rounded-kartu border-2 border-air bg-latar-kartu"
        role="img"
        aria-label={`Ilustrasi tangki tandon: ${reading.formatted_value}`}
      >
        <div
          className="absolute inset-x-0 bottom-0 bg-air transition-all duration-lembut"
          style={{ height: `${fillPercent}%` }}
        />
        {/* Garis penanda kapasitas */}
        <div
          className="pointer-events-none absolute inset-x-2 top-1/3 border-t border-dashed border-batas"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-x-2 top-2/3 border-t border-dashed border-batas"
          aria-hidden="true"
        />
      </div>

      <div className="min-w-0 flex-1 space-y-1 text-left">
        <div className="flex items-baseline gap-1.5">
          <span
            className={`angka-sensor font-extrabold tracking-tight ${
              reading.available
                ? "text-3xl text-teks sm:text-4xl"
                : "text-lg text-teks-sekunder"
            }`}
          >
            {main}
          </span>
          {unit && (
            <span className="text-base font-bold text-teks-sekunder">{unit}</span>
          )}
        </div>
        <p className="text-xs font-semibold text-air-teks">{tankCaption}</p>
        <p className="text-xs text-teks-sekunder">
          Standar: {formatRangeLabel(threshold, reading.unit)}
        </p>
      </div>
    </div>
  );
}

function GenericSensorVisual({
  reading,
  threshold,
}: {
  reading: SensorReading;
  threshold?: SensorRangeThreshold;
}) {
  const { main, unit } = getNumericDisplayParts(reading);

  return (
    <div className="rounded-kartu bg-latar-lembut p-4">
      <div className="flex items-baseline gap-1.5">
        <span
          className={`angka-sensor font-extrabold tracking-tight ${
            reading.available ? "text-4xl text-teks" : "text-xl text-teks-sekunder"
          }`}
        >
          {main}
        </span>
        {unit && (
          <span className="text-base font-bold text-teks-sekunder">{unit}</span>
        )}
      </div>
      <p className="mt-2 text-xs font-medium text-teks-sekunder">
        Standar: {formatRangeLabel(threshold, reading.unit)}
      </p>
    </div>
  );
}

function renderSensorVisual(
  sensor: SensorReading,
  threshold?: SensorRangeThreshold
): ReactNode {
  switch (sensor.key) {
    case "suhu_air":
      return <SuhuAirVisual reading={sensor} threshold={threshold} />;
    case "ph_air":
      return <PhScaleVisual reading={sensor} threshold={threshold} />;
    case "tds":
      return <TdsVisual reading={sensor} threshold={threshold} />;
    case "level_tandon":
      return <LevelTandonVisual reading={sensor} threshold={threshold} />;
    default:
      return <GenericSensorVisual reading={sensor} threshold={threshold} />;
  }
}

export function GreenhouseDetailClient({
  initialGreenhouse,
  siblingGreenhouses,
  cacheTtlSeconds,
  sensorRanges,
  availableImages,
}: GreenhouseDetailClientProps) {
  const [gh, setGh] = useState<GreenhouseStatus>(initialGreenhouse);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isCameraLive, setIsCameraLive] = useState(false);
  const [expandedGuides, setExpandedGuides] = useState<Record<string, boolean>>({});
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const tick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(tick);
  }, []);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const updated = await fetchGreenhouseDetailClient(gh.id);
      setGh(updated);
      setError(null);
      setNowMs(Date.now());
    } catch {
      setError(
        "Pembaruan data terbaru sedang tertunda. Menampilkan catatan sensor terakhir."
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

  const toggleGuide = (sensorKey: string) => {
    setExpandedGuides((prev) => ({
      ...prev,
      [sensorKey]: !prev[sensorKey],
    }));
  };

  const photoKey = resolveGreenhouseImageKey(gh.id);
  const description =
    GREENHOUSE_DESCRIPTIONS[gh.id] ??
    "Area budidaya hidroponik dengan pemantauan kualitas air dan nutrisi secara berkala.";
  const sensors = Object.values(gh.sensors);

  const formatTimestamp = (iso: string | null) =>
    nowMs !== null ? formatWaktuRelatif(iso, nowMs) : formatWaktuWita(iso);

  return (
    <div className="bg-latar text-teks">
      {/* Navigasi Atas & Header Foto Greenhouse */}
      <section className="bg-latar pb-8 pt-4 sm:pb-10 sm:pt-6">
        <div className="mx-auto max-w-6xl space-y-5 px-4 sm:px-6">
          {/* Bar Navigasi Kembali & Pilihan Cepat Greenhouse */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Link
              href="/"
              className="inline-flex min-h-sentuh items-center gap-2 self-start rounded-pill bg-latar-lembut px-4 text-xs font-bold text-primer-teks transition-colors duration-lembut hover:bg-latar-aksen"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Kembali ke Beranda</span>
            </Link>

            {siblingGreenhouses.length > 0 && (
              <nav
                aria-label="Pilih greenhouse lain"
                className="flex flex-wrap items-center gap-2"
              >
                {siblingGreenhouses.map((item) => {
                  const isActive = item.id === gh.id;
                  return (
                    <Link
                      key={item.id}
                      href={`/greenhouse/${item.id}`}
                      aria-current={isActive ? "page" : undefined}
                      className={`inline-flex min-h-sentuh items-center rounded-pill px-4 text-xs font-bold transition-colors duration-lembut ${
                        isActive
                          ? "bg-primer text-teks-terbalik shadow-kartu"
                          : "bg-latar-lembut text-teks-sekunder hover:bg-latar-aksen hover:text-teks"
                      }`}
                    >
                      {item.name}
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>

          {/* Banner Foto Greenhouse + Nama + Badge Live */}
          <div className="relative min-h-[260px] overflow-hidden rounded-besar shadow-kartu sm:min-h-[320px]">
            <div className="absolute inset-0">
              <PhotoOrPlaceholder
                src={`/images/${photoKey}`}
                alt={`Suasana ${gh.name} di ${gh.location}`}
                available={availableImages[photoKey]}
                sizes="(max-width: 768px) 100vw, 1152px"
                variant="hero"
              />
              <div className="overlay-foto absolute inset-0" aria-hidden="true" />
            </div>

            <div className="relative z-10 flex min-h-[260px] flex-col justify-end p-5 text-left sm:min-h-[320px] sm:p-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="max-w-2xl space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <StatusBadge online={gh.online} showLiveTag={isCameraLive} />
                    <span className="inline-flex items-center gap-1.5 rounded-pill bg-latar px-3 py-1 text-xs font-bold text-teks shadow-kartu">
                      <MapPin
                        className="h-3.5 w-3.5 text-primer-teks"
                        aria-hidden="true"
                      />
                      {gh.location}
                    </span>
                  </div>

                  <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-teks-terbalik sm:text-4xl">
                    {gh.name}
                  </h1>

                  <p className="text-sm leading-relaxed text-latar-lembut sm:text-base">
                    {description}
                  </p>

                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-latar-lembut">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pembaruan data: {formatTimestamp(gh.last_updated)}</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleRefresh()}
                  disabled={isRefreshing}
                  className="inline-flex min-h-sentuh shrink-0 items-center justify-center gap-2 self-start rounded-pill bg-latar px-5 py-2.5 text-xs font-bold text-teks shadow-kartu transition-colors duration-lembut hover:bg-latar-lembut disabled:opacity-60 sm:self-auto"
                >
                  <RefreshCw
                    className={`h-4 w-4 text-primer-teks ${
                      isRefreshing ? "animate-spin" : ""
                    }`}
                    aria-hidden="true"
                  />
                  <span>{isRefreshing ? "Menyegarkan..." : "Segarkan Data"}</span>
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-kartu bg-status-perhatian-bg p-4 text-sm text-status-perhatian"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <p className="text-left">{error}</p>
            </div>
          )}
        </div>
      </section>

      {/* Kamera Live go2rtc */}
      <section className="bg-latar-lembut py-8 sm:py-10">
        <RevealSection className="mx-auto max-w-6xl px-4 sm:px-6">
          <LiveCameraPlayer
            ghId={gh.id}
            ghName={gh.name}
            onLiveChange={setIsCameraLive}
          />
        </RevealSection>
      </section>

      {/* Kartu Sensor Visual yang Mudah Dipahami */}
      <section aria-labelledby="judul-sensor-detail" className="bg-latar py-12 sm:py-16">
        <RevealSection className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl space-y-2 text-left">
              <span className="text-xs font-bold uppercase tracking-wider text-primer-teks">
                Kondisi Air &amp; Nutrisi
              </span>
              <h2
                id="judul-sensor-detail"
                className="text-2xl font-extrabold tracking-tight text-teks sm:text-3xl"
              >
                Memahami Kondisi Tanaman di {gh.name}
              </h2>
              <p className="text-sm text-teks-sekunder sm:text-base">
                Setiap parameter membantu memastikan air nutrisi tetap segar dan
                seimbang untuk pertumbuhan sayuran hidroponik.
              </p>
            </div>

            <Link
              href="/edukasi"
              className="inline-flex min-h-sentuh shrink-0 items-center gap-2 self-start rounded-pill bg-primer-lembut px-5 py-2.5 text-xs font-bold text-primer-teks transition-colors duration-lembut hover:bg-latar-aksen sm:self-auto"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Panduan Hidroponik</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {sensors.map((sensor) => {
              const health = evaluateSensorHealth(sensor.key, sensor, sensorRanges);
              const guide = SENSOR_GUIDE_MAP[sensor.key];
              const threshold = sensorRanges[sensor.key];
              const isExplainOpen = Boolean(expandedGuides[sensor.key]);
              const explainRegionId = `penjelasan-sensor-${sensor.key}`;

              return (
                <article
                  key={sensor.key}
                  className="flex flex-col justify-between gap-4 rounded-besar bg-latar-kartu p-6 text-left shadow-kartu transition-transform duration-lembut hover:-translate-y-0.5"
                >
                  <div className="space-y-4">
                    {/* Baris judul kartu & status kesehatan */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primer-lembut text-primer-teks">
                          <SensorIcon sensorKey={sensor.key} className="h-5 w-5" />
                        </span>
                        <div>
                          <h3 className="text-lg font-bold text-teks">
                            {guide?.title ?? sensor.label}
                          </h3>
                          <p className="text-xs text-teks-sekunder">
                            {guide?.shortMeaning ?? "Parameter pemantauan greenhouse"}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-pill px-3 py-1.5 text-xs font-bold ${
                          SENSOR_STATUS_PILL_STYLES[health.level]
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            SENSOR_STATUS_DOT_STYLES[health.level]
                          }`}
                          aria-hidden="true"
                        />
                        {health.label}
                      </span>
                    </div>

                    {/* Visualisasi khusus sesuai jenis sensor */}
                    {renderSensorVisual(sensor, threshold)}

                    {/* Tombol "Apa artinya?" yang membuka penjelasan singkat */}
                    {guide && (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => toggleGuide(sensor.key)}
                          aria-expanded={isExplainOpen}
                          aria-controls={explainRegionId}
                          className="inline-flex min-h-sentuh items-center gap-2 rounded-pill bg-primer-lembut px-4 py-2 text-xs font-bold text-primer-teks transition-colors duration-lembut hover:bg-latar-aksen"
                        >
                          <HelpCircle className="h-4 w-4" aria-hidden="true" />
                          <span>Apa artinya?</span>
                          <ChevronDown
                            className={`h-4 w-4 transition-transform duration-lembut ${
                              isExplainOpen ? "rotate-180" : ""
                            }`}
                            aria-hidden="true"
                          />
                        </button>

                        {isExplainOpen && (
                          <div
                            id={explainRegionId}
                            className="space-y-2 rounded-kartu bg-hangat-lembut p-4 text-xs leading-relaxed text-teks sm:text-sm"
                          >
                            <p>{guide.detailedExplanation}</p>
                            <p className="font-medium text-hangat-teks">
                              Info kebun: {guide.tipPengunjung}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-teks-sekunder">
                    Diperbarui: {formatTimestamp(sensor.last_updated)}
                  </p>
                </article>
              );
            })}
          </div>
        </RevealSection>
      </section>

      {/* Ajakan Tanya Kebun & Catatan Baca-Saja */}
      <section className="bg-latar-lembut py-10 sm:py-12">
        <RevealSection className="mx-auto max-w-6xl space-y-5 px-4 sm:px-6">
          <div className="flex flex-col justify-between gap-5 rounded-besar bg-latar-kartu p-6 shadow-kartu sm:flex-row sm:items-center sm:p-8">
            <div className="max-w-xl space-y-1.5 text-left">
              <h2 className="text-xl font-extrabold tracking-tight text-teks">
                Ingin tahu lebih banyak tentang {gh.name}?
              </h2>
              <p className="text-sm text-teks-sekunder">
                Tanyakan kondisi tanaman atau cara kerja sistem hidroponik kepada
                pemandu virtual kebun.
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                openTanyaKebun(`Bagaimana kondisi ${gh.name} saat ini?`)
              }
              className="inline-flex min-h-sentuh shrink-0 items-center justify-center gap-2 self-start rounded-pill bg-primer px-6 py-3 text-sm font-bold text-teks-terbalik shadow-kartu transition-colors duration-lembut hover:bg-primer-hover sm:self-auto"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>Tanya tentang {gh.name}</span>
            </button>
          </div>

          <div className="flex items-start gap-3 rounded-kartu bg-latar-kartu p-5 text-left text-xs leading-relaxed text-teks-sekunder shadow-kartu sm:text-sm">
            <ShieldCheck
              className="mt-0.5 h-5 w-5 shrink-0 text-primer-teks"
              aria-hidden="true"
            />
            <p>
              <span className="font-bold text-teks">
                Portal Informasi Pengunjung (Baca-Saja):
              </span>{" "}
              Data diperbarui otomatis setiap {cacheTtlSeconds} detik untuk keperluan
              wisata dan edukasi. Portal ini tidak memiliki tombol atau akses kontrol
              terhadap perangkat kebun.
            </p>
          </div>
        </RevealSection>
      </section>
    </div>
  );
}
