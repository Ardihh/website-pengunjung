import Link from "next/link";
import { ArrowLeft, Sprout } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-16 text-center sm:px-6">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-kebun-100 text-kebun-700">
        <Sprout className="h-7 w-7" aria-hidden="true" />
      </div>
      <h1 className="text-2xl font-bold text-kebun-950">
        Halaman atau Greenhouse Tidak Ditemukan
      </h1>
      <p className="mt-2 text-sm text-kebun-700">
        Maaf, greenhouse yang Anda cari tidak terdaftar dalam daftar resmi portal pengunjung PD Agro Selaparang.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-kebun-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-kebun-700"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Kembali ke Beranda
      </Link>
    </div>
  );
}
