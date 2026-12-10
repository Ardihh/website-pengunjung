"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  Clock,
  Droplets,
  Info,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  RotateCcw,
  Sprout,
  Video,
  Waves,
} from "lucide-react";
import { PhotoOrPlaceholder } from "@/components/PhotoOrPlaceholder";
import { RevealSection } from "@/components/RevealSection";
import { StatusBadge } from "@/components/StatusBadge";
import { fetchGreenhousesClient } from "@/lib/api";
import type { AvailableImagesMap, PortalImageKey } from "@/lib/images";
import {
  summarizeGreenhouseCondition,
  type SensorStatusLevel,
} from "@/lib/sensor-guide";
import type { SensorRangeMap } from "@/lib/sensor-ranges";
import type { GreenhouseListResponse } from "@/types/greenhouse";

interface GreenhouseOverviewClientProps {
  initialData: GreenhouseListResponse | null;
  initialError: string | null;
  sensorRanges: SensorRangeMap;
  availableImages: AvailableImagesMap;
}

const GREENHOUSE_DESCRIPTIONS: Record<string, string> = {
  gh1: "Area budidaya sayuran daun segar seperti selada dan pakcoy dengan aliran air nutrisi yang bersih.",
  gh2: "Zona tanaman produktif dengan naungan sejuk dan pemantauan kualitas air sepanjang hari.",
  gh3: "Ruang perawatan tanaman hidroponik dari tahap bibit hingga siap dipetik oleh pengunjung.",
};

const CONDITION_PILL_STYLES: Record<SensorStatusLevel, string> = {
  normal: "bg-status-normal-bg text-status-normal",
  perhatian: "bg-status-perhatian-bg text-status-perhatian",
  bahaya: "bg-status-bahaya-bg text-status-bahaya",
  offline: "bg-status-offline-bg text-status-offline",
};

const CONDITION_DOT_STYLES: Record<SensorStatusLevel, string> = {
  normal: "bg-status-normal-titik",
  perhatian: "bg-status-perhatian-titik",
  bahaya: "bg-status-bahaya-titik",
  offline: "bg-teks-sekunder",
};

const STRIP_INFO = [
  { label: "3 Greenhouse", icon: Sprout },
  { label: "Pantauan Real-time", icon: Activity },
  { label: "Kamera Live", icon: Video },
  { label: "Lombok Timur", icon: MapPin },
] as const;

const LANGKAH_HIDROPONIK = [
  {
    step: "1",
    title: "Air Nutrisi",
    desc: "Air bersih dicampur nutrisi mineral seimbang di dalam bak tandon.",
    icon: Droplets,
    accentClass: "bg-air-lembut text-air-teks",
  },
  {
    step: "2",
    title: "Pompa Mengalirkan",
    desc: "Pompa mendorong air nutrisi mengalir perlahan menuju talang tanam.",
    icon: Waves,
    accentClass: "bg-primer-lembut text-primer-teks",
  },
  {
    step: "3",
    title: "Akar Tanaman",
    desc: "Akar menyerap air, oksigen, dan mineral langsung tanpa media tanah.",
    icon: Sprout,
    accentClass: "bg-primer-lembut text-primer-teks",
  },
  {
    step: "4",
    title: "Kembali ke Tandon",
    desc: "Sisa air kembali ke tandon untuk disirkulasikan ulang secara hemat.",
    icon: RotateCcw,
    accentClass: "bg-air-lembut text-air-teks",
  },
] as const;

const CONTOH_PERTANYAAN_BERANDA = [
  "Bagaimana kondisi Green House 1 hari ini?",
  "Mengapa hidroponik tidak memakai tanah?",
  "Apa arti nilai pH dan TDS bagi tanaman?",
];

function openTanyaKebun(question?: string) {
  window.dispatchEvent(
    new CustomEvent("buka-tanya-kebun", { detail: { question } })
  );
}

function resolveGreenhouseImageKey(ghId: string): PortalImageKey {
  if (ghId === "gh1") return "gh1.jpg";
  if (ghId === "gh2") return "gh2.jpg";
  return "gh3.jpg";
}

export function GreenhouseOverviewClient({
  initialData,
  initialError,
  sensorRanges,
  availableImages,
}: GreenhouseOverviewClientProps) {
  const [data, setData] = useState<GreenhouseListResponse | null>(initialData);
  const [error, setError] = useState<string | null>(initialError);

  const refreshSilently = useCallback(async () => {
    try {
      const fresh = await fetchGreenhousesClient();
      setData(fresh);
      setError(null);
    } catch {
      setError(
        "Pembaruan status kebun sedang tertunda. Menampilkan catatan terakhir yang tersedia."
      );
    }
  }, []);

  useEffect(() => {
    const intervalMs = (data?.cache_ttl_seconds ?? 30) * 1000;
    const timer = window.setInterval(() => {
      void refreshSilently();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [data?.cache_ttl_seconds, refreshSilently]);

  const greenhouses = data?.greenhouses ?? [];

  return (
    <div className="bg-latar text-teks">
      {/* 1. HERO LAYAR PENUH */}
      <section className="relative flex min-h-[540px] w-full items-end overflow-hidden sm:min-h-[600px] lg:min-h-[640px]">
        <div className="absolute inset-0">
          <PhotoOrPlaceholder
            src="/images/hero.jpg"
            alt="Suasana greenhouse hidroponik di Agrowisata PD Agro Selaparang, Lombok Timur"
            available={availableImages["hero.jpg"]}
            priority
            sizes="100vw"
            variant="hero"
          />
          <div className="overlay-foto absolute inset-0" aria-hidden="true" />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-12 pt-24 sm:px-6 sm:pb-16">
          <div className="max-w-2xl space-y-5 text-left">
            <span className="inline-flex items-center gap-2 rounded-pill bg-latar px-3.5 py-1.5 text-xs font-bold text-teks shadow-kartu">
              <MapPin className="h-3.5 w-3.5 text-primer-teks" aria-hidden="true" />
              PD Agro Selaparang • Lombok Timur
            </span>

            <h1 className="text-[32px] font-extrabold leading-[1.15] tracking-tight text-teks-terbalik sm:text-5xl">
              Selamat Datang di Agrowisata Hidroponik PD Agro Selaparang
            </h1>

            <p className="text-base leading-relaxed text-latar-lembut sm:text-lg">
              Nikmati suasana tiga greenhouse hidroponik kami di Lombok Timur,
              lihat pertumbuhan sayuran segar lewat kamera live, dan pelajari cara
              kerja kebun dengan bahasa yang mudah dipahami.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href="#kenali-greenhouse"
                className="inline-flex min-h-sentuh items-center gap-2 rounded-pill bg-primer px-6 py-3 text-sm font-bold text-teks-terbalik shadow-kartu transition-colors duration-lembut hover:bg-primer-hover sm:text-base"
              >
                <span>Jelajahi Greenhouse</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>

              <button
                type="button"
                onClick={() => openTanyaKebun()}
                className="inline-flex min-h-sentuh items-center gap-2 rounded-pill bg-latar px-6 py-3 text-sm font-bold text-teks shadow-kartu transition-colors duration-lembut hover:bg-latar-lembut sm:text-base"
              >
                <MessageCircle className="h-4 w-4 text-primer-teks" aria-hidden="true" />
                <span>Tanya Kebun</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. STRIP INFO CEPAT */}
      <section aria-label="Ringkasan fasilitas wisata" className="bg-latar-lembut py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 sm:px-6">
          {STRIP_INFO.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="inline-flex min-h-sentuh items-center gap-2.5 rounded-pill bg-latar-kartu px-4 py-2 text-sm font-semibold text-teks shadow-kartu"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primer-lembut text-primer-teks">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>{item.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. KENALI GREENHOUSE KAMI */}
      <section id="kenali-greenhouse" className="bg-latar py-14 sm:py-16">
        <RevealSection className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
          <div className="max-w-2xl space-y-2 text-left">
            <span className="text-xs font-bold uppercase tracking-wider text-primer-teks">
              Destinasi Kebun
            </span>
            <h2 className="text-2xl font-extrabold tracking-tight text-teks sm:text-3xl">
              Kenali Greenhouse Kami
            </h2>
            <p className="text-base text-teks-sekunder">
              Pilih salah satu greenhouse untuk menonton kamera live dan melihat kondisi
              air serta nutrisi tanaman secara lebih rinci.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-kartu bg-status-perhatian-bg p-4 text-sm text-status-perhatian"
            >
              <Info className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <p className="text-left">{error}</p>
            </div>
          )}

          {greenhouses.length === 0 ? (
            <div className="rounded-besar bg-latar-lembut p-8 text-left shadow-kartu">
              <p className="text-base font-bold text-teks">
                Daftar greenhouse sedang dimuat
              </p>
              <p className="mt-1 text-sm text-teks-sekunder">
                Pastikan layanan gateway portal aktif agar status terbaru dari ketiga
                greenhouse dapat tampil di sini.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {greenhouses.map((gh) => {
                const imgKey = resolveGreenhouseImageKey(gh.id);
                const summary = summarizeGreenhouseCondition(gh, sensorRanges);
                const desc =
                  GREENHOUSE_DESCRIPTIONS[gh.id] ??
                  "Greenhouse hidroponik dengan pemantauan kondisi air dan nutrisi yang terjaga.";

                return (
                  <article
                    key={gh.id}
                    className="group flex flex-col overflow-hidden rounded-besar bg-latar-kartu shadow-kartu transition-transform duration-lembut hover:-translate-y-1"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden">
                      <PhotoOrPlaceholder
                        src={`/images/${imgKey}`}
                        alt={`Foto suasana ${gh.name} di PD Agro Selaparang`}
                        available={availableImages[imgKey]}
                        sizes="(max-width: 768px) 100vw, 33vw"
                        placeholderLabel={gh.name}
                      />

                      <div className="absolute left-3.5 top-3.5 z-10">
                        <StatusBadge online={gh.online} showLiveTag />
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-5 p-6 text-left">
                      <div className="space-y-3">
                        <div>
                          <h3 className="text-xl font-bold text-teks">{gh.name}</h3>
                          <p className="mt-1.5 text-sm leading-relaxed text-teks-sekunder">
                            {desc}
                          </p>
                        </div>

                        <div
                          className={`inline-flex items-center gap-2 rounded-pill px-3.5 py-1.5 text-xs font-semibold ${
                            CONDITION_PILL_STYLES[summary.level]
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              CONDITION_DOT_STYLES[summary.level]
                            }`}
                            aria-hidden="true"
                          />
                          <span>{summary.text}</span>
                        </div>
                      </div>

                      <Link
                        href={`/greenhouse/${gh.id}`}
                        className="inline-flex min-h-sentuh w-full items-center justify-center gap-2 rounded-pill bg-primer-lembut px-5 py-2.5 text-sm font-bold text-primer-teks transition-colors duration-lembut hover:bg-primer hover:text-teks-terbalik"
                      >
                        <span>Lihat Detail &amp; Kamera</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </RevealSection>
      </section>

      {/* 4. BAGAIMANA HIDROPONIK BEKERJA */}
      <section className="bg-latar-lembut py-14 sm:py-16">
        <RevealSection className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
          <div className="max-w-2xl space-y-2 text-left">
            <span className="text-xs font-bold uppercase tracking-wider text-air-teks">
              Alur Sirkulasi Kebun
            </span>
            <h2 className="text-2xl font-extrabold tracking-tight text-teks sm:text-3xl">
              Bagaimana Hidroponik Bekerja
            </h2>
            <p className="text-base text-teks-sekunder">
              Tanpa menggunakan tanah, sayuran di greenhouse tumbuh subur berkat aliran
              air bernutrisi yang berputar terus-menerus.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {LANGKAH_HIDROPONIK.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="relative flex flex-col justify-between rounded-besar bg-latar-kartu p-6 text-left shadow-kartu transition-transform duration-lembut hover:-translate-y-1"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span
                        className={`flex h-12 w-12 items-center justify-center rounded-kartu ${item.accentClass}`}
                      >
                        <Icon className="h-6 w-6" aria-hidden="true" />
                      </span>
                      <span className="rounded-pill bg-latar-lembut px-3 py-1 text-xs font-bold text-teks-sekunder">
                        Langkah {item.step}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-lg font-bold text-teks">{item.title}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-teks-sekunder">
                        {item.desc}
                      </p>
                    </div>
                  </div>

                  {idx < LANGKAH_HIDROPONIK.length - 1 && (
                    <div
                      className="mt-4 hidden items-center justify-end text-primer-teks lg:flex"
                      aria-hidden="true"
                    >
                      <ArrowRight className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </RevealSection>
      </section>

      {/* 5. TANYA KEBUN */}
      <section className="bg-latar py-14 sm:py-16">
        <RevealSection className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="rounded-besar bg-latar-lembut p-6 shadow-kartu sm:p-10">
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="space-y-4 text-left lg:col-span-6">
                <span className="inline-flex items-center gap-2 rounded-pill bg-primer-lembut px-3.5 py-1 text-xs font-bold text-primer-teks">
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Pemandu Kebun Interaktif
                </span>
                <h2 className="text-2xl font-extrabold tracking-tight text-teks sm:text-3xl">
                  Penasaran dengan Tanaman atau Kondisi Greenhouse?
                </h2>
                <p className="text-base leading-relaxed text-teks-sekunder">
                  Klik salah satu contoh pertanyaan di samping untuk langsung membuka
                  chat Tanya Kebun dan mendapatkan penjelasan singkat seputar wisata
                  hidroponik kami.
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => openTanyaKebun()}
                    className="inline-flex min-h-sentuh items-center gap-2 rounded-pill bg-primer px-6 py-3 text-sm font-bold text-teks-terbalik shadow-kartu transition-colors duration-lembut hover:bg-primer-hover"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Buka Tanya Kebun</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3 text-left lg:col-span-6">
                <p className="text-xs font-bold uppercase tracking-wider text-teks-sekunder">
                  Klik untuk langsung bertanya:
                </p>
                <div className="flex flex-col gap-3">
                  {CONTOH_PERTANYAAN_BERANDA.map((question) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => openTanyaKebun(question)}
                      className="flex min-h-sentuh w-full items-center justify-between gap-3 rounded-kartu bg-latar-kartu px-5 py-3.5 text-left text-sm font-semibold text-teks shadow-kartu transition-all duration-lembut hover:-translate-y-0.5 hover:bg-primer hover:text-teks-terbalik"
                    >
                      <span>{question}</span>
                      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </RevealSection>
      </section>

      {/* 6. INFO KUNJUNGAN */}
      <section className="bg-latar-lembut py-14 sm:py-16">
        <RevealSection className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
          <div className="max-w-2xl space-y-2 text-left">
            <span className="text-xs font-bold uppercase tracking-wider text-primer-teks">
              Informasi Pengunjung
            </span>
            <h2 className="text-2xl font-extrabold tracking-tight text-teks sm:text-3xl">
              Info Kunjungan
            </h2>
            <p className="text-base text-teks-sekunder">
              Informasi dasar bagi tamu keluarga, pelajar, dan rombongan studi wisata.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {/* TODO: isi data asli dari pengelola */}
            <div className="rounded-besar bg-latar-kartu p-6 text-left shadow-kartu">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-kartu bg-primer-lembut text-primer-teks">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-bold text-teks">Lokasi Kebun</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-teks-sekunder">
                Agrowisata PD Agro Selaparang, Kabupaten Lombok Timur, Nusa Tenggara
                Barat.
              </p>
            </div>

            {/* TODO: isi data asli dari pengelola */}
            <div className="rounded-besar bg-latar-kartu p-6 text-left shadow-kartu">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-kartu bg-hangat-lembut text-hangat-teks">
                <Clock className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-bold text-teks">Jam Kunjungan</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-teks-sekunder">
                Jadwal kunjungan resmi belum diisi (menunggu konfirmasi pengelola
                kebun).
              </p>
            </div>

            {/* TODO: isi data asli dari pengelola */}
            <div className="rounded-besar bg-latar-kartu p-6 text-left shadow-kartu">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-kartu bg-air-lembut text-air-teks">
                <Phone className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-bold text-teks">Kontak Pengelola</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-teks-sekunder">
                Informasi kontak dan pemesanan rombongan belum diisi oleh pengelola.
              </p>
            </div>
          </div>
        </RevealSection>
      </section>
    </div>
  );
}
