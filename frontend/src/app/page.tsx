import Link from "next/link";
import { BookOpen, Eye, ShieldCheck, Sprout } from "lucide-react";
import { GreenhouseOverviewClient } from "@/components/GreenhouseOverviewClient";
import { fetchGreenhousesServer } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { data, error } = await fetchGreenhousesServer();

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
      {/* Bagian Hero & Informasi Singkat Agrowisata */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-kebun-800 via-kebun-700 to-kebun-600 p-6 text-white shadow-card sm:p-8">
        <div className="relative z-10 max-w-3xl space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-kebun-50 backdrop-blur-sm">
            <Sprout className="h-3.5 w-3.5" aria-hidden="true" />
            Agrowisata Hidroponik • Lombok Timur
          </span>

          <h1 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">
            Selamat Datang di Portal Pengunjung PD Agro Selaparang
          </h1>

          <p className="text-sm leading-relaxed text-kebun-50/95 sm:text-base">
            Jelajahi kondisi nyata 3 greenhouse hidroponik kami melalui data sensor
            lingkungan dan nutrisi yang diperbarui secara berkala. Portal ini dirancang
            terbuka untuk pengunjung wisata edukasi agar dapat melihat cara kerja
            pertanian modern secara aman tanpa perlu login.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/edukasi"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-kebun-800 shadow-sm transition-colors hover:bg-kebun-50"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Pelajari Hidroponik
            </Link>

            <a
              href="#info-keamanan"
              className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              Tentang Data Real-Time
            </a>
          </div>
        </div>
      </section>

      {/* Kartu 3 Greenhouse */}
      <GreenhouseOverviewClient initialData={data} initialError={error} />

      {/* Ringkasan Edukatif & Arsitektur Read-Only untuk Pengunjung */}
      <section
        id="info-keamanan"
        className="grid grid-cols-1 gap-4 rounded-2xl border border-kebun-200/80 bg-white p-5 shadow-sm md:grid-cols-3"
      >
        <div className="space-y-1.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-kebun-950">
            <Sprout className="h-4 w-4 text-kebun-600" aria-hidden="true" />
            3 Unit Greenhouse Terpantau
          </h3>
          <p className="text-xs leading-relaxed text-kebun-700">
            Setiap unit memantau suhu larutan, pH air, kepekatan nutrisi (TDS), dan
            ketersediaan air di tandon untuk menjaga kesegaran tanaman.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-kebun-950">
            <Eye className="h-4 w-4 text-kebun-600" aria-hidden="true" />
            Diperbarui Tiap 30 Detik
          </h3>
          <p className="text-xs leading-relaxed text-kebun-700">
            Data disajikan melalui cache gateway di perangkat edge sehingga akses banyak
            pengunjung tetap ringan, cepat di ponsel, dan menjaga kestabilan sensor IoT.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-kebun-950">
            <ShieldCheck className="h-4 w-4 text-kebun-600" aria-hidden="true" />
            Portal Publik Read-Only
          </h3>
          <p className="text-xs leading-relaxed text-kebun-700">
            Pengunjung hanya dapat melihat informasi dan edukasi. Kontrol pompa, katup,
            atau perangkat kebun tetap terpisah pada sistem pengelola internal.
          </p>
        </div>
      </section>
    </div>
  );
}
