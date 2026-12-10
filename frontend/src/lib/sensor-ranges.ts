import fs from "node:fs";
import path from "node:path";
import { load as parseYaml } from "js-yaml";

export interface SensorRangeThreshold {
  normalMin: number | null;
  normalMax: number | null;
  attentionMin: number | null;
  attentionMax: number | null;
}

export type SensorRangeMap = Record<string, SensorRangeThreshold>;

interface RawSensorRangeYaml {
  sensors?: Record<
    string,
    {
      normal_min?: unknown;
      normal_max?: unknown;
      attention_min?: unknown;
      attention_max?: unknown;
    }
  >;
}

function toFiniteOrNull(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) {
    return val;
  }
  return null;
}

function resolveSensorRangesPath(): string | null {
  const custom = process.env.SENSOR_RANGES_PATH?.trim();
  const candidates = [
    ...(custom ? [custom] : []),
    path.resolve(process.cwd(), "config", "sensor_ranges.yaml"),
    path.resolve(process.cwd(), "..", "config", "sensor_ranges.yaml"),
    "/app/config/sensor_ranges.yaml",
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Membaca standar rentang sensor secara langsung dari `config/sensor_ranges.yaml`
 * di sisi server agar tidak ada angka batas budidaya yang di-hardcode di kode frontend.
 */
export function loadSensorRanges(): SensorRangeMap {
  const filePath = resolveSensorRangesPath();
  if (!filePath) {
    return {};
  }

  try {
    const rawText = fs.readFileSync(filePath, "utf-8");
    const parsed = parseYaml(rawText) as RawSensorRangeYaml | null;
    const rawSensors = parsed?.sensors;
    if (!rawSensors || typeof rawSensors !== "object") {
      return {};
    }

    const result: SensorRangeMap = {};
    for (const [key, entry] of Object.entries(rawSensors)) {
      if (!entry || typeof entry !== "object") continue;
      result[key] = {
        normalMin: toFiniteOrNull(entry.normal_min),
        normalMax: toFiniteOrNull(entry.normal_max),
        attentionMin: toFiniteOrNull(entry.attention_min),
        attentionMax: toFiniteOrNull(entry.attention_max),
      };
    }
    return result;
  } catch {
    return {};
  }
}
