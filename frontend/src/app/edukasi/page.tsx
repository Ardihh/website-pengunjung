import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Droplets,
  ShieldCheck,
  Sprout,
  Sun,
} from "lucide-react";
import { SensorIcon } from "@/components/SensorIcon";
import { SENSOR_GUIDE_MAP } from "@/lib/sensor-guide";

export const metadata: Metadata = {
  title: "Edukasi Hidroponik",
  description:
    "Panduan pengenalan budidaya hidroponik, cara membaca sensor pH, TDS, suhu air, dan tandon di agrowisata PD Agro Selaparang.",
};

export default function EdukasiPage() {
  const sensorGuides = Object.values(SENSOR_GUIDE_MAP);

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl border border-kebun-200 bg-white px-3.5 py-2 text-xs font-semibold text-kebun-800 shadow-sm transition-colors hover:bg-kebun-50"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Kembali ke Beranda
        </Link>
      </div>

      {/* Header Halaman Edukasi */}
      <section className="rounded-3xl bg-gradient-to-br from-kebun-800 to-kebun-600 p-6 text-white shadow-card sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          Wisata Edukasi Pertanian Modern
        </span>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Mengenal Hidroponik di PD Agro Selaparang
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-kebun-50/95 sm:text-base">
          Hidroponik adalah teknik menanam tanpa media tanah dengan mengalirkan air
          yang telah diperkaya nutrisi mineral langsung ke akar tanaman di dalam
          lingkungan greenhouse yang terkendali.
        </p>
      </section>

      {/* Keunggulan & Cara Kerja */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <article className="rounded-2xl border border-kebun-200/80 bg-white p-5 shadow-card">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-kebun-100 text-kebun-700">
            <Droplets className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-3 text-base font-bold text-kebun-950">
            Hemat Air Hingga 80–90%
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-kebun-700 sm:text-sm">
            Air nutrisi bersirkulasi secara tertutup dari tandon menuju talang tanam lalu
            kembali lagi ke tandon, sehingga sangat efisien untuk wilayah Lombok Timur.
          </p>
        </article>

        <article className="rounded-2xl border border-kebun-200/80 bg-white p-5 shadow-card">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-kebun-100 text-kebun-700">
            <Sun className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-3 text-base font-bold text-kebun-950">
            Terlindungi di Greenhouse
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-kebun-700 sm:text-sm">
            Atap plastik UV dan jaring serangga melindungi tanaman dari hujan deras,
            terik berlebih, serta hama sehingga panen lebih bersih dan seragam.
          </p>
        </article>

        <article className="rounded-2xl border border-kebun-200/80 bg-white p-5 shadow-card">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-kebun-100 text-kebun-700">
            <Sprout className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-3 text-base font-bold text-kebun-950">
            Pemantauan Berbasis Sensor
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-kebun-700 sm:text-sm">
            Pengelola memantau kualitas larutan secara otomatis menggunakan sensor IoT
            yang terhubung ke sistem kendali internal Home Assistant.
          </p>
        </article>
      </section>

      {/* Panduan 4 Parameter Utama */}
      <section aria-labelledby="judul-parameter-hidroponik" className="space-y-4">
        <div>
          <h2
            id="judul-parameter-hidroponik"
            className="text-xl font-bold text-kebun-950"
          >
            Cara Membaca 4 Parameter Sensor Kebun
          </h2>
          <p className="mt-1 text-sm text-kebun-700">
            Saat Anda membuka kartu Green House 1, 2, atau 3, berikut arti setiap angka
            yang tampil di layar:
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {sensorGuides.map((guide) => (
            <article
              key={guide.key}
              className="rounded-2xl border border-kebun-200/80 bg-white p-5 shadow-card"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-kebun-100 text-kebun-700">
                    <SensorIcon sensorKey={guide.key} className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-kebun-950">
                      {guide.title}
                    </h3>
                    <p className="text-xs font-semibold text-kebun-700">
                      Rentang ideal: {guide.idealRangeLabel}
                    </p>
                  </div>
                </div>
              </div>

              <p className="mt-3 text-sm font-medium text-kebun-900">
                {guide.shortMeaning}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-kebun-700 sm:text-sm">
                {guide.detailedExplanation}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Edukasi Keamanan IoT di Agrowisata */}
      <section className="rounded-2xl border border-kebun-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-kebun-100 text-kebun-700">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="space-y-2">
            <h2 className="text-base font-bold text-kebun-950 sm:text-lg">
              Mengapa Pengunjung Tidak Bisa Mengontrol Pompa dari Portal Ini?
            </h2>
            <p className="text-xs leading-relaxed text-kebun-700 sm:text-sm">
              Sistem hidroponik sangat bergantung pada kestabilan sirkulasi air dan dosis
              pupuk. Jika pompa dimatikan atau dosis nutrisi diubah sembarangan, tanaman
              dapat layu dalam hitungan jam. Oleh karena itu:
            </p>
            <ul className="space-y-1.5 text-xs text-kebun-800 sm:text-sm">
              <li className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-kebun-600"
                  aria-hidden="true"
                />
                <span>
                  Portal pengunjung hanya membaca salinan data aman dari gateway setiap 30
                  detik.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-kebun-600"
                  aria-hidden="true"
                />
                <span>
                  Kendali aktuator seperti pompa nutrisi dan blower sepenuhnya berada di
                  dashboard admin internal petugas kebun.
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-5">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-kebun-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-kebun-700"
          >
            Lihat Data Live 3 Greenhouse
          </Link>
        </div>
      </section>
    </div>
  );
}
