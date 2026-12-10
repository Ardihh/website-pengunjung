import Link from "next/link";
import { Sprout } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-garis bg-kartu transition-colors duration-halus">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-7 text-sm text-tinta-sekunder sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1 text-left">
          <p className="flex items-center gap-2 font-serif text-base font-semibold text-tinta">
            <Sprout className="h-4 w-4 text-daun-teks" aria-hidden="true" />
            PD Agro Selaparang, Lombok Timur
          </p>
          <p className="text-xs text-tinta-redam">
            Portal informasi pengunjung greenhouse hidroponik (baca-saja) • Data diperbarui tiap 30 detik melalui gateway.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
          <Link
            href="/edukasi"
            className="inline-flex min-h-sentuh items-center rounded-lg border border-garis bg-kertas px-3.5 py-2 text-tinta transition-colors duration-halus hover:border-daun hover:text-daun-teks"
          >
            Panduan Hidroponik
          </Link>
        </div>
      </div>
    </footer>
  );
}
