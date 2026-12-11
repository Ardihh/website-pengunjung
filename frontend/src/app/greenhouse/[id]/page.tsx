import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertCircle } from "lucide-react";
import Link from "next/link";
import { GreenhouseDetailClient } from "@/components/GreenhouseDetailClient";
import {
  fetchGreenhouseDetailServer,
  fetchGreenhousesServer,
} from "@/lib/api";
import { getAvailablePortalImages } from "@/lib/images";
import { loadSensorRanges } from "@/lib/sensor-ranges";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const { data } = await fetchGreenhouseDetailServer(id);
  return {
    title: data
      ? `${data.name} - Agrowisata PD Agro Selaparang`
      : "Detail Greenhouse",
  };
}

export default async function GreenhouseDetailPage({ params }: PageProps) {
  const { id } = await params;
  const [detailRes, listRes] = await Promise.all([
    fetchGreenhouseDetailServer(id),
    fetchGreenhousesServer(),
  ]);

  if (detailRes.notFound) {
    notFound();
  }

  if (!detailRes.data) {
    return (
      <div className="bg-latar py-12">
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
          <div className="flex items-start gap-3 rounded-besar bg-status-perhatian-bg p-6 text-sm text-status-perhatian shadow-kartu">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="space-y-4">
              <p className="font-bold">
                {detailRes.error ?? "Gagal memuat data greenhouse."}
              </p>
              <Link
                href="/"
                className="inline-flex min-h-sentuh items-center rounded-pill bg-primer px-5 py-2.5 text-xs font-bold text-teks-terbalik shadow-kartu transition-colors duration-lembut hover:bg-primer-hover"
              >
                Kembali ke Beranda
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const siblings = (listRes.data?.greenhouses ?? []).map((gh) => ({
    id: gh.id,
    name: gh.name,
  }));

  const sensorRanges = loadSensorRanges();
  const availableImages = getAvailablePortalImages();

  return (
    <GreenhouseDetailClient
      initialGreenhouse={detailRes.data}
      siblingGreenhouses={siblings}
      cacheTtlSeconds={listRes.data?.cache_ttl_seconds ?? 30}
      sensorRanges={sensorRanges}
      availableImages={availableImages}
    />
  );
}
