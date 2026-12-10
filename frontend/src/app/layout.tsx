import type { Metadata, Viewport } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { TanyaKebunWidget } from "@/components/TanyaKebunWidget";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Portal Pengunjung Agrowisata | PD Agro Selaparang",
    template: "%s | PD Agro Selaparang",
  },
  description:
    "Pantau kondisi sensor hidroponik secara real-time (read-only), lihat kamera greenhouse, dan pelajari budidaya hidroponik di PD Agro Selaparang, Lombok Timur.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#268850",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="flex min-h-screen flex-col font-sans">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
        <TanyaKebunWidget />
      </body>
    </html>
  );
}
