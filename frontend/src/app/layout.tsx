import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { TanyaKebunWidget } from "@/components/TanyaKebunWidget";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-fraunces",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Buku Lapangan Kebun | PD Agro Selaparang, Lombok Timur",
    template: "%s | PD Agro Selaparang",
  },
  description:
    "Catatan lapangan pengunjung agrowisata PD Agro Selaparang, Lombok Timur: pantau kondisi sensor hidroponik (read-only), lihat kamera live greenhouse, dan pelajari budidaya hidroponik.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F6F1E7" },
    { media: "(prefers-color-scheme: dark)", color: "#111B13" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${fraunces.variable} ${plusJakartaSans.variable}`}
    >
      <body className="flex min-h-screen flex-col bg-kertas font-sans text-tinta transition-colors duration-halus">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
        <TanyaKebunWidget />
      </body>
    </html>
  );
}
