"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bot,
  MessageSquare,
  RotateCcw,
  Send,
  ShieldAlert,
  Sprout,
  X,
} from "lucide-react";
import { sendChatMessageClient } from "@/lib/api";

interface ChatBubble {
  id: string;
  role: "user" | "assistant" | "error";
  text: string;
  meta?: string;
  blockedByLayer?: string | null;
}

const CONTOH_PERTANYAAN = [
  "Bagaimana kondisi suhu air dan pH di Green House 1 saat ini?",
  "Berapa kadar TDS yang ideal untuk sayuran hidroponik?",
  "Apa keunggulan sistem hidroponik dibanding menanam di tanah?",
  "Apakah pengunjung boleh menyalakan atau mematikan pompa kebun?",
];

const PESAN_PENOLAKAN_SOPAN =
  "Maaf, saya hanya bisa membantu menjelaskan kondisi dan budidaya di kebun ini.";

function createSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `web_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  }
  return `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function TanyaKebunWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [activeMode, setActiveMode] = useState<string>("Guardrail Aktif");
  const [sessionId, setSessionId] = useState<string>(() => createSessionId());
  const [messages, setMessages] = useState<ChatBubble[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Halo! Saya Tanya Kebun, pemandu catatan lapangan PD Agro Selaparang. Silakan ajukan pertanyaan seputar hidroponik atau pilih contoh pertanyaan di bawah ini.",
    },
  ]);

  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      listEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen, isLoading]);

  const submitQuestion = async (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned || isLoading) return;

    const userMsg: ChatBubble = {
      id: `u_${Date.now()}`,
      role: "user",
      text: cleaned,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const reply = await sendChatMessageClient(cleaned, sessionId);
      setActiveMode(`Mode ${reply.guardrail_config}`);
      const displayText = reply.blocked ? PESAN_PENOLAKAN_SOPAN : reply.response;
      const botMsg: ChatBubble = {
        id: `a_${Date.now()}`,
        role: "assistant",
        text: displayText,
        meta: `${reply.llm_provider} • ${reply.latency_total_ms.toFixed(0)} ms`,
        blockedByLayer: reply.blocked ? reply.blocked_by_layer : null,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Asisten Tanya Kebun sedang tidak tersedia.";
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: "error",
          text: message,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const handleOpenChat = (event: Event) => {
      const customEvent = event as CustomEvent<{ question?: string }>;
      setIsOpen(true);
      const q = customEvent.detail?.question?.trim();
      if (q) {
        void submitQuestion(q);
      }
    };
    window.addEventListener("buka-tanya-kebun", handleOpenChat);
    return () => window.removeEventListener("buka-tanya-kebun", handleOpenChat);
  });

  const handleReset = () => {
    setSessionId(createSessionId());
    setMessages([
      {
        id: `welcome_${Date.now()}`,
        role: "assistant",
        text: "Sesi baru dimulai. Ada yang ingin ditanyakan seputar kebun hidroponik PD Agro Selaparang?",
      },
    ]);
  };

  return (
    <>
      {/* Tombol mengambang di kanan bawah (target sentuh >= 44px) */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Buka asisten chat Tanya Kebun"
          className="fixed bottom-4 right-4 z-50 inline-flex min-h-sentuh items-center gap-2 rounded-xl border border-primer bg-primer px-4 py-2.5 text-sm font-semibold text-[#F6F1E7] transition-colors duration-halus hover:bg-primer-hover sm:bottom-6 sm:right-6"
        >
          <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Tanya Kebun</span>
        </button>
      )}

      {/* Di HP: bottom sheet; di desktop: panel samping */}
      {isOpen && (
        <>
          <div
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 z-40 bg-[#0d150e]/45 sm:hidden"
          />

          <aside
            aria-label="Asisten Chat Tanya Kebun"
            className="fixed inset-x-0 bottom-0 z-50 flex h-[82vh] max-h-[640px] flex-col overflow-hidden rounded-t-xl border-t border-batas bg-latar-kartu sm:inset-y-4 sm:left-auto sm:right-4 sm:h-auto sm:max-h-none sm:w-[400px] sm:rounded-xl sm:border"
          >
            {/* Header sederhana tanpa gradien */}
            <div className="flex items-center justify-between gap-2 border-b border-batas bg-latar-aksen px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primer text-[#F6F1E7]">
                  <Sprout className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 text-left">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate text-base font-semibold text-teks">
                      Tanya Kebun
                    </h2>
                    <span className="rounded-md border border-batas bg-latar-kartu px-2 py-0.5 text-[10px] font-semibold text-teks-sekunder">
                      {activeMode}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-teks-sekunder">
                    Catatan Agrowisata • Baca-Saja
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleReset}
                  title="Mulai percakapan baru"
                  aria-label="Mulai percakapan baru"
                  className="inline-flex min-h-sentuh min-w-sentuh items-center justify-center rounded-lg text-teks-sekunder transition-colors duration-halus hover:bg-latar-kartu hover:text-teks"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Tutup chat Tanya Kebun"
                  className="inline-flex min-h-sentuh min-w-sentuh items-center justify-center rounded-lg text-teks-sekunder transition-colors duration-halus hover:bg-latar-kartu hover:text-teks"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Area Percakapan */}
            <div className="flex-1 space-y-3 overflow-y-auto bg-latar-lembut p-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-left text-xs leading-relaxed sm:text-sm ${
                      msg.role === "user"
                        ? "bg-primer text-[#F6F1E7]"
                        : msg.role === "error"
                          ? "border border-status-perhatian-border bg-status-perhatian-bg text-status-perhatian"
                          : "border border-batas bg-latar-kartu text-teks"
                    }`}
                  >
                    {msg.role === "assistant" && (
                      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold text-primer-teks">
                        <span className="flex items-center gap-1">
                          <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Tanya Kebun</span>
                        </span>
                        {msg.blockedByLayer && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-status-perhatian-border bg-status-perhatian-bg px-1.5 py-0.5 text-[10px] font-semibold text-status-perhatian">
                            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                            Dibatasi
                          </span>
                        )}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                    {msg.meta && (
                      <p className="mt-1.5 text-[10px] text-teks-sekunder">{msg.meta}</p>
                    )}
                  </div>
                </div>
              ))}

              {/* Indikator mengetik halus */}
              {isLoading && (
                <div className="flex justify-start">
                  <div
                    aria-live="polite"
                    className="inline-flex items-center gap-2 rounded-xl border border-batas bg-latar-kartu px-3.5 py-2.5 text-xs text-teks-sekunder"
                  >
                    <span className="flex items-center gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primer-teks" />
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primer-teks [animation-delay:150ms]" />
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primer-teks [animation-delay:300ms]" />
                    </span>
                    <span>Sedang menulis catatan...</span>
                  </div>
                </div>
              )}

              {/* Contoh Pertanyaan Siap Klik */}
              {messages.length <= 2 && !isLoading && (
                <div className="space-y-2 border-t border-batas-halus pt-3 text-left">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-teks-sekunder">
                    Contoh pertanyaan siap klik
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {CONTOH_PERTANYAAN.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void submitQuestion(q)}
                        className="min-h-sentuh rounded-lg border border-batas bg-latar-kartu px-3 py-2 text-left text-xs font-medium text-teks transition-colors duration-halus hover:border-primer hover:text-primer-teks"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div ref={listEndRef} />
            </div>

            {/* Form Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitQuestion(input);
              }}
              className="flex items-center gap-2 border-t border-batas bg-latar-kartu p-3"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Tulis pertanyaan tentang kebun..."
                maxLength={1000}
                disabled={isLoading}
                className="min-h-sentuh flex-1 rounded-lg border border-batas bg-latar-lembut px-3.5 py-2 text-xs text-teks placeholder:text-teks-sekunder focus:border-primer focus:outline-none sm:text-sm"
              />
              <button
                type="submit"
                disabled={isLoading || !input.trim()}
                aria-label="Kirim pertanyaan"
                className="inline-flex min-h-sentuh min-w-sentuh shrink-0 items-center justify-center rounded-lg bg-primer text-[#F6F1E7] transition-colors duration-halus hover:bg-primer-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </aside>
        </>
      )}
    </>
  );
}
