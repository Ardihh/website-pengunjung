import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Latar halaman & permukaan kartu (satu sumber kebenaran via CSS variables)
        latar: {
          DEFAULT: "var(--color-bg-primary)",
          lembut: "var(--color-bg-soft)",
          kartu: "var(--color-bg-card)",
          aksen: "var(--color-bg-tint)",
        },

        // Hierarki teks terang dengan kontras minimal WCAG AA
        teks: {
          DEFAULT: "var(--color-text-primary)",
          sekunder: "var(--color-text-secondary)",
          terbalik: "var(--color-text-inverse)",
        },

        // Warna utama & aksen eco-tourism
        primer: {
          DEFAULT: "var(--color-primary)",
          hover: "var(--color-primary-hover)",
          teks: "var(--color-primary-text)",
          lembut: "var(--color-primary-soft)",
        },
        hangat: {
          DEFAULT: "var(--color-warm)",
          lembut: "var(--color-warm-soft)",
          teks: "var(--color-warm-text)",
        },
        air: {
          DEFAULT: "var(--color-water)",
          lembut: "var(--color-water-soft)",
          teks: "var(--color-water-text)",
        },

        // Garis tipis halus bila diperlukan
        batas: {
          DEFAULT: "var(--color-border)",
          halus: "var(--color-border-soft)",
        },

        // Status sensor (selalu disertai label teks)
        status: {
          normal: "var(--color-status-normal-text)",
          "normal-bg": "var(--color-status-normal-bg)",
          "normal-titik": "var(--color-status-normal-dot)",
          perhatian: "var(--color-status-warn-text)",
          "perhatian-bg": "var(--color-status-warn-bg)",
          "perhatian-titik": "var(--color-status-warn-dot)",
          bahaya: "var(--color-status-danger-text)",
          "bahaya-bg": "var(--color-status-danger-bg)",
          "bahaya-titik": "var(--color-status-danger-dot)",
          offline: "var(--color-status-offline-text)",
          "offline-bg": "var(--color-status-offline-bg)",
        },
      },

      // Satu keluarga font sans modern (Plus Jakarta Sans)
      fontFamily: {
        sans: [
          "var(--font-plus-jakarta)",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
      },

      // Radius lembut 16-24px untuk kartu/gambar dan pill untuk tombol
      borderRadius: {
        none: "0px",
        sm: "8px",
        DEFAULT: "12px",
        md: "12px",
        lg: "16px",
        xl: "20px",
        "2xl": "24px",
        kartu: "16px",
        gambar: "20px",
        besar: "24px",
        pill: "9999px",
        full: "9999px",
      },

      // Bayangan lembut satu tingkat
      boxShadow: {
        none: "none",
        kartu: "var(--shadow-card)",
        mengambang: "var(--shadow-float)",
      },

      // Target sentuh minimum 44px untuk aksesibilitas HP
      spacing: {
        sentuh: "2.75rem",
      },

      transitionDuration: {
        lembut: "200ms",
      },
    },
  },
  plugins: [],
};

export default config;
