import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { TanyaKebunWidget } from "@/components/TanyaKebunWidget";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Agrowisata Hidroponik PD Agro Selaparang | Lombok Timur",
    template: "%s | PD Agro Selaparang",
  },
  description:
    "Portal pengunjung agrowisata hidroponik PD Agro Selaparang, Lombok Timur. Jelajahi greenhouse, lihat kamera live, pelajari hidroponik, dan tanyakan seputar kebun.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={plusJakartaSans.variable}>
      <body className="flex min-h-screen flex-col bg-latar font-sans text-teks">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
        <TanyaKebunWidget />
      </body>
    </html>
  );
}
