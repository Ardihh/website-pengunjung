"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Home, Sprout } from "lucide-react";

export function SiteHeader() {
  const pathname = usePathname();

  const isHome = pathname === "/" || pathname.startsWith("/greenhouse");
  const isEdukasi = pathname.startsWith("/edukasi");

  return (
    <header className="sticky top-0 z-30 border-b border-batas-halus bg-latar">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Link
          href="/"
          className="flex min-h-sentuh items-center gap-3 self-start transition-opacity duration-lembut hover:opacity-85 sm:self-auto"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primer text-teks-terbalik">
            <Sprout className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 text-left">
            <p className="truncate text-base font-bold tracking-tight text-teks">
              PD Agro Selaparang
            </p>
            <p className="truncate text-xs font-medium text-teks-sekunder">
              Agrowisata Hidroponik • Lombok Timur
            </p>
          </div>
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="flex items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0"
        >
          <Link
            href="/"
            className={`inline-flex min-h-sentuh shrink-0 items-center gap-2 rounded-pill px-4 py-2 text-sm font-semibold transition-colors duration-lembut ${
              isHome
                ? "bg-primer text-teks-terbalik"
                : "bg-latar-lembut text-teks hover:bg-latar-aksen"
            }`}
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            Beranda
          </Link>

          <Link
            href="/edukasi"
            className={`inline-flex min-h-sentuh shrink-0 items-center gap-2 rounded-pill px-4 py-2 text-sm font-semibold transition-colors duration-lembut ${
              isEdukasi
                ? "bg-primer text-teks-terbalik"
                : "bg-latar-lembut text-teks hover:bg-latar-aksen"
            }`}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Edukasi Hidroponik
          </Link>
        </nav>
      </div>
    </header>
  );
}
