"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ChevronRight,
  Clock,
  MapPin,
  RefreshCw,
} from "lucide-react";
import { SensorIcon } from "@/components/SensorIcon";
import { StatusBadge } from "@/components/StatusBadge";
import { fetchGreenhousesClient } from "@/lib/api";
import { evaluateSensorHealth, formatWaktuWita } from "@/lib/sensor-guide";
import type { GreenhouseListResponse } from "@/types/greenhouse";

interface GreenhouseOverviewClientProps {
  initialData: GreenhouseListResponse | null;
  initialError: string | null;
}

const DOT_TONE_CLASS = {
  ideal: "bg-kebun-500",
  perhatian: "bg-amber-500",
  offline: "bg-slate-300",
} as const;

export function GreenhouseOverviewClient({
  initialData,
  initialError,
}: GreenhouseOverviewClientProps) {
  const [data, setData] = useState<GreenhouseListResponse | null>(initialData);
  const [error, setError] = useState<string | null>(initialError);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const fresh = await fetchGreenhousesClient();
      setData(fresh);
      setError(null);
    } catch {
      setError(
        "Pembaruan otomatis gagal terhubung ke gateway. Menampilkan data terakhir yang tersedia."
      );
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const intervalMs = (data?.cache_ttl_seconds ?? 30) * 1000;
    const timer = window.setInterval(() => {
      void handleRefresh();
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [data?.cache_ttl_seconds, handleRefresh]);

  const greenhouses = data?.greenhouses ?? [];
  const onlineCount = greenhouses.filter((gh) => gh.online).length;

  return (
    <section aria-labelledby="judul-daftar-greenhouse" className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-kebun-200/80 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="judul-daftar-greenhouse"
            className="text-lg font-bold text-kebun-950 sm:text-xl"
          >
            Kondisi 3 Greenhouse Hidroponik
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-kebun-700">
            <span className="font-semibold text-kebun-800">
              {data
                ? `${onlineCount} dari ${data.total} greenhouse online`
                : "Status belum tersedia"}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-kebun-600" aria-hidden="true" />
              Sinkronisasi cache: {formatWaktuWita(data?.last_cache_refresh ?? null)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={isRefreshing}
          className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-kebun-300 bg-kebun-50 px-3.5 py-2 text-xs font-semibold text-kebun-800 transition-colors hover:bg-kebun-100 disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          {isRefreshing ? "Menyegarkan..." : "Segarkan Data"}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
          <p>{error}</p>
        </div>
      )}

      {greenhouses.length === 0 ? (
        <div className="rounded-2xl border border-kebun-200 bg-white p-8 text-center shadow-card">
          <p className="text-sm font-medium text-kebun-800">
            Data greenhouse belum tersedia saat ini. Pastikan layanan backend gateway aktif dan file konfigurasi whitelist terpasang.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {greenhouses.map((gh) => {
            const sensorList = Object.values(gh.sensors);

            return (
              <article
                key={gh.id}
                className="group flex flex-col justify-between rounded-2xl border border-kebun-200/80 bg-white p-5 shadow-card transition-all hover:-translate-y-0.5 hover:border-kebun-400"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-lg font-bold text-kebun-950">
                        {gh.name}
                      </h3>
                      <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-kebun-700">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-kebun-600" aria-hidden="true" />
                        <span className="truncate">{gh.location}</span>
                      </p>
                    </div>
                    <StatusBadge online={gh.online} />
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    {sensorList.map((sensor) => {
                      const health = evaluateSensorHealth(sensor.key, sensor);
                      return (
                        <div
                          key={sensor.key}
                          className="rounded-xl border border-kebun-100 bg-kebun-50/70 p-3"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-kebun-700">
                              <SensorIcon
                                sensorKey={sensor.key}
                                className="h-3.5 w-3.5 text-kebun-600"
                              />
                              <span className="truncate">{sensor.label}</span>
                            </span>
                            <span
                              title={health.label}
                              className={`h-2 w-2 shrink-0 rounded-full ${DOT_TONE_CLASS[health.tone]}`}
                            />
                          </div>
                          <p
                            className={`mt-1.5 text-base font-bold tracking-tight ${
                              sensor.available
                                ? "text-kebun-950"
                                : "text-sm font-medium text-slate-400"
                            }`}
                          >
                            {sensor.formatted_value}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 border-t border-kebun-100 pt-3.5">
                  <p className="flex items-center gap-1.5 text-[11px] text-kebun-700">
                    <Clock className="h-3.5 w-3.5 text-kebun-600" aria-hidden="true" />
                    Update sensor: {formatWaktuWita(gh.last_updated)}
                  </p>

                  <Link
                    href={`/greenhouse/${gh.id}`}
                    className="mt-3 flex w-full items-center justify-between rounded-xl bg-kebun-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-kebun-700"
                  >
                    <span>Lihat Detail & Penjelasan</span>
                    <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
