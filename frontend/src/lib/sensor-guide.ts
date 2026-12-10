import type { SensorReading } from "@/types/greenhouse";

export interface SensorGuideInfo {
  key: string;
  title: string;
  idealRangeLabel: string;
  shortMeaning: string;
  detailedExplanation: string;
  tipPengunjung: string;
  minIdeal: number;
  maxIdeal: number;
}

/** Referensi edukatif parameter sensor hidroponik untuk tampilan detail & halaman edukasi. */
export const SENSOR_GUIDE_MAP: Record<string, SensorGuideInfo> = {
  suhu_air: {
    key: "suhu_air",
    title: "Suhu Air Nutrisi",
    idealRangeLabel: "20 – 28 °C",
    shortMeaning: "Menjaga kadar oksigen terlarut dan kesehatan akar tanaman.",
    detailedExplanation:
      "Suhu larutan nutrisi memengaruhi jumlah oksigen terlarut (DO) di air. Jika air terlalu hangat (di atas 29–30 °C), kadar oksigen menurun sehingga akar rentan stres dan busuk; jika terlalu dingin, penyerapan nutrisi melambat.",
    tipPengunjung:
      "Pada siang hari yang terik di Lombok Timur, sirkulasi air dan naungan greenhouse membantu menjaga suhu tandon tetap stabil.",
    minIdeal: 18,
    maxIdeal: 30,
  },
  ph_air: {
    key: "ph_air",
    title: "pH Air (Tingkat Keasaman)",
    idealRangeLabel: "5,5 – 6,5 pH",
    shortMeaning: "Menentukan kelancaran penyerapan unsur hara oleh akar.",
    detailedExplanation:
      "Skala pH menunjukkan tingkat keasaman atau kebasaan larutan nutrisi. Pada rentang sedikit asam (5,5–6,5), unsur hara makro dan mikro seperti nitrogen, kalium, kalsium, dan zat besi larut optimal sehingga mudah diserap tanaman.",
    tipPengunjung:
      "Jika pH terlalu tinggi atau terlalu rendah, akar tidak dapat menyerap nutrisi meskipun pupuk di dalam tandon sudah mencukupi.",
    minIdeal: 5.5,
    maxIdeal: 6.5,
  },
  tds: {
    key: "tds",
    title: "TDS (Total Dissolved Solids)",
    idealRangeLabel: "600 – 1.200 ppm",
    shortMeaning: "Mengukur kepekatan pupuk/nutrisi AB Mix terlarut dalam air.",
    detailedExplanation:
      "TDS menunjukkan jumlah padatan nutrisi mineral terlarut dalam satuan ppm (parts per million). Kebutuhan TDS berbeda pada tiap fase tumbuh: bibit muda membutuhkan konsentrasi lebih rendah, sedangkan fase vegetatif atau berbuah memerlukan nutrisi lebih pekat.",
    tipPengunjung:
      "Nilai TDS yang terjaga memastikan daun tumbuh segar tanpa kekurangan hara atau kelebihan garam mineral.",
    minIdeal: 500,
    maxIdeal: 1400,
  },
  level_tandon: {
    key: "level_tandon",
    title: "Level Tandon Air",
    idealRangeLabel: "≥ 40 %",
    shortMeaning: "Menunjukkan ketersediaan cadangan air nutrisi di bak penampungan.",
    detailedExplanation:
      "Sensor level memantau ketinggian volume air di dalam tandon utama. Cadangan air yang cukup menjaga pompa sirkulasi terus mengalirkan nutrisi ke seluruh talang hidroponik secara merata tanpa kekeringan.",
    tipPengunjung:
      "Ketika tanaman tumbuh besar dan cuaca cerah, penguapan meningkat sehingga volume tandon lebih cepat berkurang.",
    minIdeal: 30,
    maxIdeal: 100,
  },
};

export interface SensorHealthEvaluation {
  tone: "ideal" | "perhatian" | "offline";
  label: string;
}

/** Mengevaluasi kondisi pembacaan sensor terhadap rentang ideal hidroponik. */
export function evaluateSensorHealth(
  sensorKey: string,
  reading?: SensorReading
): SensorHealthEvaluation {
  if (!reading || !reading.available || typeof reading.value !== "number") {
    return { tone: "offline", label: "Tidak tersedia" };
  }

  const guide = SENSOR_GUIDE_MAP[sensorKey];
  if (!guide) {
    return { tone: "ideal", label: "Terbaca" };
  }

  if (reading.value >= guide.minIdeal && reading.value <= guide.maxIdeal) {
    return { tone: "ideal", label: "Ideal" };
  }

  return { tone: "perhatian", label: "Di luar rentang ideal" };
}

/** Memformat timestamp ISO ke waktu lokal WITA (Lombok Timur). */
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
