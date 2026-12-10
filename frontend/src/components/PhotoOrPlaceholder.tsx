"use client";

import Image from "next/image";
import { useState } from "react";
import { Sprout } from "lucide-react";

interface PhotoOrPlaceholderProps {
  src: string;
  alt: string;
  available: boolean;
  priority?: boolean;
  sizes?: string;
  variant?: "hero" | "card";
  placeholderLabel?: string;
  className?: string;
}

/**
 * Menampilkan foto menggunakan `next/image` (lazy-load kecuali hero).
 * Jika berkas foto belum tersedia, menampilkan placeholder gradien hijau lembut dengan ikon tanaman.
 */
export function PhotoOrPlaceholder({
  src,
  alt,
  available,
  priority = false,
  sizes = "(max-width: 768px) 100vw, 33vw",
  variant = "card",
  placeholderLabel,
  className = "",
}: PhotoOrPlaceholderProps) {
  const [hasError, setHasError] = useState(false);

  if (available && !hasError) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        priority={priority}
        loading={priority ? "eager" : "lazy"}
        sizes={sizes}
        onError={() => setHasError(true)}
        className={`object-cover ${className}`}
      />
    );
  }

  if (variant === "hero") {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex h-full w-full items-center justify-end bg-gradient-to-br from-primer via-primer-hover to-teks pr-8 sm:pr-16 ${className}`}
      >
        <div className="flex flex-col items-center gap-3 text-teks-terbalik opacity-25">
          <Sprout className="h-28 w-28 sm:h-40 sm:w-40" aria-hidden="true" />
        </div>
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={alt}
      className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-primer-lembut via-latar-aksen to-latar-lembut px-4 text-center ${className}`}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-latar-kartu text-primer-teks shadow-kartu">
        <Sprout className="h-6 w-6" aria-hidden="true" />
      </span>
      {placeholderLabel && (
        <span className="text-xs font-semibold text-teks-sekunder">
          {placeholderLabel}
        </span>
      )}
    </div>
  );
}
