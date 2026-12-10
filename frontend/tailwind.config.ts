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
        kebun: {
          50: "#f2fbf5",
          100: "#e1f6e8",
          200: "#c4ecd2",
          300: "#95dcb0",
          400: "#5ec486",
          500: "#37a866",
          600: "#268850",
          700: "#216c42",
          800: "#1e5637",
          900: "#1a472f",
          950: "#0d271a",
        },
        tanah: {
          50: "#faf8f4",
          100: "#f3efe6",
          200: "#e6decb",
        },
      },
      fontFamily: {
        sans: [
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
      boxShadow: {
        card: "0 1px 3px rgba(16, 42, 27, 0.06), 0 8px 24px -6px rgba(26, 71, 47, 0.08)",
      },
    },
  },
  plugins: [],
};

export default config;
