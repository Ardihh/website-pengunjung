import Link from "next/link";
import { ArrowLeft, Sprout } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start px-4 py-16 text-left sm:px-6">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-kartu bg-primer-lembut text-primer-teks">
        <Sprout className="h-7 w-7" aria-hidden="true" />
      </div>
      <h1 className="text-2xl font-extrabold text-teks">
        Halaman atau Greenhouse Tidak Ditemukan
      </h1>
      <p className="mt-2 text-base text-teks-sekunder">
        Maaf, halaman atau greenhouse yang Anda cari tidak terdaftar dalam portal
        pengunjung PD Agro Selaparang.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex min-h-sentuh items-center gap-2 rounded-pill bg-primer px-5 py-2.5 text-sm font-bold text-teks-terbalik shadow-kartu transition-colors duration-lembut hover:bg-primer-hover"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Kembali ke Beranda
      </Link>
    </div>
  );
}
