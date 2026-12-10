import Link from "next/link";
import { Sprout } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="border-t border-batas-halus bg-latar">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-teks-sekunder sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1 text-left">
          <p className="flex items-center gap-2 text-base font-bold text-teks">
            <Sprout className="h-4 w-4 text-primer-teks" aria-hidden="true" />
            Agrowisata PD Agro Selaparang, Lombok Timur
          </p>
          <p className="text-xs text-teks-sekunder">
            Portal informasi pengunjung greenhouse hidroponik (baca-saja, tanpa login).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
          <Link
            href="/"
            className="inline-flex min-h-sentuh items-center rounded-pill bg-latar-lembut px-4 py-2 text-xs text-teks transition-colors duration-lembut hover:bg-latar-aksen"
          >
            Beranda
          </Link>
          <Link
            href="/edukasi"
            className="inline-flex min-h-sentuh items-center rounded-pill bg-latar-lembut px-4 py-2 text-xs text-teks transition-colors duration-lembut hover:bg-latar-aksen"
          >
            Edukasi Hidroponik
          </Link>
        </div>
      </div>
    </footer>
  );
}
