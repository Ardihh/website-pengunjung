"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const STORAGE_KEY = "agro-tema";

export function ThemeToggle() {
  const [isDark, setIsDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const saved = window.localStorage.getItem(STORAGE_KEY);
    const root = document.documentElement;
    if (saved === "dark") {
      root.classList.add("dark");
      root.classList.remove("light");
      setIsDark(true);
    } else if (saved === "light") {
      root.classList.add("light");
      root.classList.remove("dark");
      setIsDark(false);
    } else {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      setIsDark(prefersDark);
    }
  }, []);

  const toggleTheme = () => {
    const root = document.documentElement;
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (nextDark) {
      root.classList.add("dark");
      root.classList.remove("light");
      window.localStorage.setItem(STORAGE_KEY, "dark");
    } else {
      root.classList.add("light");
      root.classList.remove("dark");
      window.localStorage.setItem(STORAGE_KEY, "light");
    }
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={
        mounted && isDark
          ? "Ganti ke mode terang kertas"
          : "Ganti ke mode gelap kebun"
      }
      title={mounted && isDark ? "Mode Terang" : "Mode Gelap"}
      className="inline-flex min-h-sentuh min-w-sentuh items-center justify-center rounded-lg border border-garis bg-kertas text-tinta transition-colors duration-halus hover:border-daun hover:text-daun-teks"
    >
      {mounted && isDark ? (
        <Sun className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}
