"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Home, ShieldCheck, Sprout } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";

export function SiteHeader() {
  const pathname = usePathname();

  const isHome = pathname === "/" || pathname.startsWith("/greenhouse");
  const isEdukasi = pathname.startsWith("/edukasi");

  return (
    <header className="border-b border-garis bg-kartu transition-colors duration-halus">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex min-h-sentuh items-center gap-3 transition-opacity duration-halus hover:opacity-85"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-daun text-[#F6F1E7]">
              <Sprout className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 text-left">
              <p className="truncate font-serif text-base font-semibold tracking-tight text-tinta sm:text-lg">
                PD Agro Selaparang
              </p>
              <p className="truncate text-xs text-tinta-sekunder">
                Buku Lapangan • Lombok Timur
              </p>
            </div>
          </Link>

          <div className="sm:hidden">
            <ThemeToggle />
          </div>
        </div>

        <nav
          aria-label="Navigasi utama portal"
          className="flex items-center gap-2 overflow-x-auto"
        >
          <Link
            href="/"
            className={`inline-flex min-h-sentuh shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors duration-halus ${
              isHome
                ? "bg-daun text-[#F6F1E7]"
                : "border border-garis bg-kertas text-tinta hover:border-daun hover:text-daun-teks"
            }`}
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            Beranda
          </Link>

          <Link
            href="/edukasi"
            className={`inline-flex min-h-sentuh shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors duration-halus ${
              isEdukasi
                ? "bg-daun text-[#F6F1E7]"
                : "border border-garis bg-kertas text-tinta hover:border-daun hover:text-daun-teks"
            }`}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Edukasi Hidroponik
          </Link>

          <span className="hidden min-h-sentuh items-center gap-1.5 rounded-lg border border-garis-halus bg-catatan px-3 py-2 text-xs font-medium text-tinta-sekunder md:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5 text-daun-teks" aria-hidden="true" />
            Baca-Saja
          </span>

          <div className="hidden sm:block">
            <ThemeToggle />
          </div>
        </nav>
      </div>
    </header>
  );
}
