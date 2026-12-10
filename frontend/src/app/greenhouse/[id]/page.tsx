import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertCircle } from "lucide-react";
import Link from "next/link";
import { GreenhouseDetailClient } from "@/components/GreenhouseDetailClient";
import {
  fetchGreenhouseDetailServer,
  fetchGreenhousesServer,
} from "@/lib/api";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const { data } = await fetchGreenhouseDetailServer(id);
  return {
    title: data ? `${data.name} - Monitoring Sensor` : "Detail Greenhouse",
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
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
          <div className="space-y-3">
            <p className="font-semibold">
              {detailRes.error ?? "Gagal memuat data greenhouse."}
            </p>
            <Link
              href="/"
              className="inline-block rounded-xl bg-primer px-4 py-2 text-xs font-semibold text-white hover:bg-primer-hover"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const siblings = (listRes.data?.greenhouses ?? []).map((gh) => ({
    id: gh.id,
    name: gh.name,
  }));

  return (
    <GreenhouseDetailClient
      initialGreenhouse={detailRes.data}
      siblingGreenhouses={siblings}
      cacheTtlSeconds={listRes.data?.cache_ttl_seconds ?? 30}
    />
  );
}
