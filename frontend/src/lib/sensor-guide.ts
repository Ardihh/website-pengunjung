import type { PortalImageKey } from "@/lib/images";
import type { SensorRangeMap, SensorRangeThreshold } from "@/lib/sensor-ranges";
import type { GreenhouseStatus, SensorReading } from "@/types/greenhouse";

export const GREENHOUSE_DESCRIPTIONS: Record<string, string> = {
  gh1: "Area budidaya sayuran daun segar seperti selada dan pakcoy dengan aliran air nutrisi yang bersih.",
  gh2: "Zona tanaman produktif dengan naungan sejuk dan pemantauan kualitas air sepanjang hari.",
  gh3: "Ruang perawatan tanaman hidroponik dari tahap bibit hingga siap dipetik oleh pengunjung.",
};

export function resolveGreenhouseImageKey(ghId: string): PortalImageKey {
  if (ghId === "gh1") return "gh1.jpg";
  if (ghId === "gh2") return "gh2.jpg";
  return "gh3.jpg";
}

export function openTanyaKebun(question?: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("buka-tanya-kebun", { detail: { question } })
  );
}

export interface SensorGuideInfo {
  key: string;
  title: string;
  shortMeaning: string;
  detailedExplanation: string;
  tipPengunjung: string;
  idealRangeLabel?: string;
}

/**
 * Penjelasan edukatif parameter sensor untuk pengunjung awam.
 * Angka rentang standar tidak di-hardcode di sini, melainkan dibaca dari `config/sensor_ranges.yaml`.
 */
export const SENSOR_GUIDE_MAP: Record<string, SensorGuideInfo> = {
  suhu_air: {
    key: "suhu_air",
    title: "Suhu Air",
    shortMeaning: "Menjaga kadar oksigen terlarut agar akar tanaman tetap sehat.",
    detailedExplanation:
      "Suhu larutan nutrisi memengaruhi jumlah oksigen terlarut di dalam air. Jika air terlalu hangat, oksigen menurun sehingga akar mudah stres; jika terlalu dingin, penyerapan hara melambat.",
    tipPengunjung:
      "Pada siang hari di Lombok Timur, sirkulasi air dan naungan atap greenhouse menjaga suhu tandon tetap stabil.",
  },
  ph_air: {
    key: "ph_air",
    title: "pH Air",
    shortMeaning: "pH menunjukkan tingkat keasaman air nutrisi.",
    detailedExplanation:
      "Skala pH menentukan seberapa mudah akar menyerap unsur hara makro dan mikro. Bila air terlalu asam atau terlalu basa, nutrisi di tandon mengendap dan sulit diserap tanaman.",
    tipPengunjung:
      "Pemeriksaan pH rutin memastikan pupuk cair benar-benar termanfaatkan oleh daun dan batang.",
  },
  tds: {
    key: "tds",
    title: "TDS (Nutrisi)",
    shortMeaning: "Mengukur kepekatan pupuk hidroponik yang larut di air.",
    detailedExplanation:
      "TDS menunjukkan banyaknya mineral nutrisi terlarut dalam satuan ppm (parts per million). Bibit muda membutuhkan larutan lebih ringan dibanding tanaman dewasa.",
    tipPengunjung:
      "Nilai TDS yang terjaga membantu pertumbuhan daun segar tanpa kelebihan garam mineral.",
  },
  level_tandon: {
    key: "level_tandon",
    title: "Level Tandon",
    shortMeaning: "Menunjukkan sisa cadangan air nutrisi di bak penampungan.",
    detailedExplanation:
      "Sensor level memantau volume air di dalam tandon utama agar pompa sirkulasi tetap dapat mengalirkan larutan nutrisi ke seluruh talang tanam.",
    tipPengunjung:
      "Saat cuaca cerah dan tanaman membesar, penguapan meningkat sehingga isi tandon lebih cepat turun.",
  },
};

export type SensorStatusLevel = "normal" | "perhatian" | "bahaya" | "offline";

export const SENSOR_STATUS_PILL_STYLES: Record<SensorStatusLevel, string> = {
  normal: "bg-status-normal-bg text-status-normal",
  perhatian: "bg-status-perhatian-bg text-status-perhatian",
  bahaya: "bg-status-bahaya-bg text-status-bahaya",
  offline: "bg-status-offline-bg text-status-offline",
};

export const SENSOR_STATUS_DOT_STYLES: Record<SensorStatusLevel, string> = {
  normal: "bg-status-normal-titik",
  perhatian: "bg-status-perhatian-titik",
  bahaya: "bg-status-bahaya-titik",
  offline: "bg-teks-sekunder",
};

export interface SensorHealthEvaluation {
  tone: "ideal" | "perhatian" | "offline";
  level: SensorStatusLevel;
  label: string;
}

function formatNumberId(num: number): string {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(num);
}

/** Membentuk label rentang standar dari konfigurasi `sensor_ranges.yaml`. */
export function formatRangeLabel(
  threshold?: SensorRangeThreshold,
  unit?: string | null
): string {
  if (!threshold || threshold.normalMin === null || threshold.normalMax === null) {
    return "Sesuai standar budidaya";
  }
  const suffix = unit ? ` ${unit}` : "";
  return `${formatNumberId(threshold.normalMin)} – ${formatNumberId(threshold.normalMax)}${suffix}`;
}

/**
 * Mengevaluasi pembacaan sensor berdasarkan ambang dari `sensor_ranges.yaml`
 * dengan label bahasa awam: "Normal", "Perlu perhatian", atau "Di luar batas".
 */
export function evaluateSensorHealth(
  sensorKey: string,
  reading?: SensorReading,
  rangeMap?: SensorRangeMap
): SensorHealthEvaluation {
  if (!reading || !reading.available || typeof reading.value !== "number") {
    return { tone: "offline", level: "offline", label: "Tidak tersedia" };
  }

  const threshold = rangeMap?.[sensorKey];
  if (
    !threshold ||
    threshold.normalMin === null ||
    threshold.normalMax === null
  ) {
    return { tone: "ideal", level: "normal", label: "Terbaca" };
  }

  const val = reading.value;
  if (val >= threshold.normalMin && val <= threshold.normalMax) {
    return { tone: "ideal", level: "normal", label: "Normal" };
  }

  const hasAttentionBounds =
    threshold.attentionMin !== null && threshold.attentionMax !== null;
  if (
    hasAttentionBounds &&
    val >= (threshold.attentionMin as number) &&
    val <= (threshold.attentionMax as number)
  ) {
    return { tone: "perhatian", level: "perhatian", label: "Perlu perhatian" };
  }

  return { tone: "perhatian", level: "bahaya", label: "Di luar batas" };
}

/**
 * Menghasilkan ringkasan kondisi satu baris yang ramah wisatawan untuk kartu Beranda,
 * dievaluasi langsung dari konfigurasi `sensor_ranges.yaml`.
 */
export function summarizeGreenhouseCondition(
  greenhouse: GreenhouseStatus,
  rangeMap?: SensorRangeMap
): { level: SensorStatusLevel; text: string } {
  const readings = Object.values(greenhouse.sensors);
  const evaluations = readings.map((sensor) =>
    evaluateSensorHealth(sensor.key, sensor, rangeMap)
  );

  if (evaluations.some((ev) => ev.level === "bahaya")) {
    return { level: "bahaya", text: "Kondisi tanaman: di luar batas" };
  }
  if (evaluations.some((ev) => ev.level === "perhatian")) {
    return { level: "perhatian", text: "Kondisi tanaman: perlu perhatian" };
  }
  if (greenhouse.online) {
    return { level: "normal", text: "Kondisi tanaman: baik" };
  }
  return { level: "offline", text: "Kondisi tanaman: data sedang offline" };
}

/** Memformat timestamp ISO ke format relatif bahasa Indonesia ("2 menit lalu"). */
export function formatWaktuRelatif(
  isoTimestamp: string | null,
  nowMs: number = Date.now()
): string {
  if (!isoTimestamp) {
    return "Belum ada pembaruan";
  }
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return "Belum ada pembaruan";
  }

  const diffSeconds = Math.max(0, Math.floor((nowMs - parsed.getTime()) / 1000));
  if (diffSeconds < 15) {
    return "Baru saja";
  }
  if (diffSeconds < 60) {
    return `${diffSeconds} detik lalu`;
  }
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes} menit lalu`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} jam lalu`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) {
    return "Kemarin";
  }
  return `${diffDays} hari lalu`;
}

/** Memformat timestamp ISO ke waktu lokal WITA (Lombok Timur) untuk tooltip/detail. */
export function formatWaktuWita(isoTimestamp: string | null): string {
  if (!isoTimestamp) {
    return "Belum ada pembaruan";
  }
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return "Belum ada pembaruan";
  }

  try {
    const formatted = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Makassar",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(date);
    return `${formatted} WITA`;
  } catch {
    return date.toLocaleString("id-ID");
  }
}
