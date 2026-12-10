"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Home, ShieldCheck, Sprout } from "lucide-react";

export function SiteHeader() {
  const pathname = usePathname();

  const isHome = pathname === "/" || pathname.startsWith("/greenhouse");
  const isEdukasi = pathname.startsWith("/edukasi");

  return (
    <header className="sticky top-0 z-40 border-b border-kebun-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex items-center gap-3 transition-opacity hover:opacity-90"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-kebun-500 to-kebun-700 text-white shadow-sm">
              <Sprout className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-bold tracking-tight text-kebun-950">
                PD Agro Selaparang
              </p>
              <p className="truncate text-xs font-medium text-kebun-700">
                Portal Pengunjung Agrowisata • Lombok Timur
              </p>
            </div>
          </Link>

          <span className="inline-flex items-center gap-1 rounded-full border border-kebun-200 bg-kebun-50 px-2.5 py-1 text-[11px] font-semibold text-kebun-800 sm:hidden">
            <ShieldCheck className="h-3.5 w-3.5 text-kebun-600" aria-hidden="true" />
            Read-Only
          </span>
        </div>

        <nav
          aria-label="Navigasi utama portal"
          className="flex items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0"
        >
          <Link
            href="/"
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
              isHome
                ? "bg-kebun-600 text-white shadow-sm"
                : "text-kebun-800 hover:bg-kebun-100"
            }`}
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            Beranda
          </Link>

          <Link
            href="/edukasi"
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
              isEdukasi
                ? "bg-kebun-600 text-white shadow-sm"
                : "text-kebun-800 hover:bg-kebun-100"
            }`}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Edukasi Hidroponik
          </Link>

          <span className="hidden items-center gap-1.5 rounded-full border border-kebun-200 bg-kebun-50 px-3 py-1.5 text-xs font-semibold text-kebun-800 md:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5 text-kebun-600" aria-hidden="true" />
            Mode Publik Read-Only
          </span>
        </nav>
      </div>
    </header>
  );
}
