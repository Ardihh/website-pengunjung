import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Permukaan kertas & kartu (krem kertas di terang, hijau hutan malam di gelap)
        kertas: "var(--bg-kertas)",
        kartu: "var(--bg-kartu)",
        catatan: "var(--bg-catatan)",

        // Garis tipis pemisah warna tanah muda
        garis: {
          DEFAULT: "var(--border-tanah)",
          halus: "var(--border-halus)",
        },

        // Hierarki teks dengan kontras minimal WCAG AA
        tinta: {
          DEFAULT: "var(--text-utama)",
          sekunder: "var(--text-sekunder)",
          redam: "var(--text-redam)",
        },

        // Warna identitas "Buku Lapangan Kebun"
        daun: {
          DEFAULT: "var(--brand-daun)",
          hover: "var(--brand-daun-hover)",
          teks: "var(--brand-daun-teks)",
          lembut: "var(--brand-daun-lembut)",
        },
        tanah: {
          DEFAULT: "var(--brand-tanah)",
          teks: "var(--brand-tanah-teks)",
          lembut: "var(--brand-tanah-lembut)",
        },
        matahari: {
          DEFAULT: "var(--aksen-matahari)",
          teks: "var(--aksen-matahari-teks)",
          lembut: "var(--aksen-matahari-lembut)",
        },

        // Skala hijau "kebun" untuk komponen lama (Detail, Edukasi, Chat, Kamera)
        kebun: {
          50: "#F1F8F2",
          100: "#DFF0E2",
          200: "#BFE0C6",
          300: "#93C9A0",
          400: "#62AC75",
          500: "#3F9457",
          600: "#2E7D46",
          700: "#256A3A",
          800: "#1F5530",
          900: "#1A4528",
          950: "#0F2918",
        },

        // Warna status semantik (selalu dipasangkan dengan teks label)
        status: {
          normal: "var(--status-normal-teks)",
          "normal-bg": "var(--status-normal-bg)",
          "normal-border": "var(--status-normal-border)",
          perhatian: "var(--status-perhatian-teks)",
          "perhatian-bg": "var(--status-perhatian-bg)",
          "perhatian-border": "var(--status-perhatian-border)",
          bahaya: "var(--status-bahaya-teks)",
          "bahaya-bg": "var(--status-bahaya-bg)",
          "bahaya-border": "var(--status-bahaya-border)",
          offline: "var(--status-offline-teks)",
          "offline-bg": "var(--status-offline-bg)",
          "offline-border": "var(--status-offline-border)",
        },
      },

      boxShadow: {
        card: "0 1px 2px rgba(27, 43, 31, 0.06), 0 4px 12px rgba(27, 43, 31, 0.05)",
      },

      fontFamily: {
        serif: ["var(--font-fraunces)", "Georgia", "Cambria", "serif"],
        sans: [
          "var(--font-jakarta)",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
      },

      // Skala jarak konsisten untuk buku lapangan (target sentuh minimum 44px)
      spacing: {
        sentuh: "2.75rem", // 44px minimum touch target
        kartu: "1.25rem",  // 20px padding internal kartu
        bagian: "2.5rem",  // 40px jeda antar bagian
      },

      // Radius dibatasi maksimal rounded-xl (12px) sesuai panduan desain
      borderRadius: {
        none: "0px",
        sm: "4px",
        DEFAULT: "6px",
        md: "6px",
        lg: "8px",
        xl: "12px",
      },

      // Transisi halus 150-250ms tanpa animasi berlebihan
      transitionDuration: {
        halus: "180ms",
      },
    },
  },
  plugins: [],
};

export default config;
