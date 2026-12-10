import Link from "next/link";
import { Leaf, ShieldCheck } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-kebun-200/80 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-kebun-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <p className="flex items-center gap-2 font-bold text-kebun-950">
            <Leaf className="h-4 w-4 text-kebun-600" aria-hidden="true" />
            Agrowisata Hidroponik PD Agro Selaparang
          </p>
          <p className="text-xs text-kebun-700">
            Lombok Timur, Nusa Tenggara Barat • Data sensor disegarkan berkala setiap 30 detik dari cache gateway.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-kebun-700">
          <span className="inline-flex items-center gap-1 rounded-lg bg-kebun-50 px-2.5 py-1.5 text-kebun-800">
            <ShieldCheck className="h-3.5 w-3.5 text-kebun-600" aria-hidden="true" />
            Akses Publik Tanpa Kontrol Aktuator
          </span>
          <Link href="/edukasi" className="underline decoration-kebun-300 hover:text-kebun-950">
            Panduan Hidroponik
          </Link>
        </div>
      </div>
    </footer>
  );
}
