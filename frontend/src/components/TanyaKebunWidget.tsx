"use client";

import { useEffect, useRef, useState } from "react";
import {
  MessageCircle,
  RotateCcw,
  Send,
  ShieldAlert,
  Sprout,
  X,
} from "lucide-react";
import { ChatMessageBody } from "@/components/ChatMessageBody";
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
  const [activeMode, setActiveMode] = useState<string>("Mode Aktif");
  const [sessionId, setSessionId] = useState<string>(() => createSessionId());
  const [messages, setMessages] = useState<ChatBubble[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Halo! Saya pemandu Tanya Kebun di PD Agro Selaparang. Silakan tanya seputar tanaman hidroponik atau pilih pertanyaan di bawah ini.",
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
        text: "Percakapan baru dimulai. Ada yang ingin Anda tanyakan seputar greenhouse hidroponik PD Agro Selaparang?",
      },
    ]);
  };

  return (
    <>
      {/* Tombol mengambang bulat berikon + label (target sentuh >= 44px) */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Buka asisten chat Tanya Kebun"
          className="fixed bottom-4 right-4 z-50 inline-flex min-h-sentuh items-center gap-2.5 rounded-pill bg-primer px-5 py-3 text-sm font-bold text-teks-terbalik shadow-mengambang transition-colors duration-lembut hover:bg-primer-hover sm:bottom-6 sm:right-6"
        >
          <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>Tanya Kebun</span>
        </button>
      )}

      {/* Di HP: bottom sheet hampir layar penuh; di desktop: panel samping */}
      {isOpen && (
        <>
          <div
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 z-40 bg-teks opacity-40 sm:hidden"
          />

          <aside
            aria-label="Asisten Chat Tanya Kebun"
            className="fixed inset-x-0 bottom-0 z-50 flex h-[90dvh] max-h-[calc(100dvh-1rem)] flex-col overflow-hidden rounded-t-besar bg-latar-kartu shadow-mengambang sm:inset-y-5 sm:left-auto sm:right-5 sm:h-auto sm:max-h-none sm:w-[410px] sm:rounded-besar"
          >
            {/* Header hijau dengan teks putih */}
            <div className="flex items-center justify-between gap-2 bg-primer px-4 py-3.5 text-teks-terbalik">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primer-hover text-teks-terbalik">
                  <Sprout className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 text-left">
                  <div className="flex items-center gap-1.5">
                    <h2 className="shrink-0 text-base font-extrabold text-teks-terbalik">
                      Tanya Kebun
                    </h2>
                    <span className="shrink-0 whitespace-nowrap rounded-pill bg-primer-hover px-2 py-0.5 text-[10px] font-bold text-teks-terbalik">
                      {activeMode}
                    </span>
                  </div>
                  <p className="truncate text-xs text-latar-lembut">
                    Pemandu Agrowisata • Baca-Saja
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleReset}
                  title="Mulai percakapan baru"
                  aria-label="Mulai percakapan baru"
                  className="inline-flex min-h-sentuh min-w-sentuh items-center justify-center rounded-full text-teks-terbalik transition-colors duration-lembut hover:bg-primer-hover"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Tutup chat Tanya Kebun"
                  className="inline-flex min-h-sentuh min-w-sentuh items-center justify-center rounded-full text-teks-terbalik transition-colors duration-lembut hover:bg-primer-hover"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Area Percakapan */}
            <div className="flex-1 space-y-3.5 overflow-y-auto bg-latar-lembut p-4">
              {messages.map((msg) => {
                const isUser = msg.role === "user";
                const isError = msg.role === "error";

                return (
                  <div
                    key={msg.id}
                    className={`flex items-end gap-2 ${
                      isUser ? "justify-end" : "justify-start"
                    }`}
                  >
                    {!isUser && (
                      <span
                        aria-hidden="true"
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full shadow-kartu ${
                          isError
                            ? "bg-status-perhatian-bg text-status-perhatian"
                            : "bg-primer-lembut text-primer-teks"
                        }`}
                      >
                        <Sprout className="h-3.5 w-3.5" />
                      </span>
                    )}

                    <div
                      className={`max-w-[82%] rounded-besar px-4 py-3 text-left text-xs shadow-kartu sm:text-sm ${
                        isUser
                          ? "rounded-br-sm bg-primer text-teks-terbalik"
                          : isError
                            ? "rounded-bl-sm bg-status-perhatian-bg text-status-perhatian"
                            : "rounded-bl-sm bg-latar-kartu text-teks"
                      }`}
                    >
                      {msg.role === "assistant" && msg.blockedByLayer && (
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 rounded-pill bg-status-perhatian-bg px-2.5 py-0.5 text-[10px] font-bold text-status-perhatian">
                            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                            Topik Dibatasi
                          </span>
                        </div>
                      )}

                      <ChatMessageBody text={msg.text} isUserBubble={isUser} />

                      {msg.meta && (
                        <p
                          className={`mt-1.5 text-[10px] ${
                            isUser ? "text-latar-lembut" : "text-teks-sekunder"
                          }`}
                        >
                          {msg.meta}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Indikator mengetik halus */}
              {isLoading && (
                <div className="flex items-end justify-start gap-2">
                  <span
                    aria-hidden="true"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primer-lembut text-primer-teks shadow-kartu"
                  >
                    <Sprout className="h-3.5 w-3.5" />
                  </span>
                  <div
                    aria-live="polite"
                    className="inline-flex items-center gap-2.5 rounded-besar rounded-bl-sm bg-latar-kartu px-4 py-3 text-xs text-teks-sekunder shadow-kartu"
                  >
                    <span className="flex items-center gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primer-teks" />
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primer-teks [animation-delay:150ms]" />
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primer-teks [animation-delay:300ms]" />
                    </span>
                    <span>Sedang menyiapkan jawaban...</span>
                  </div>
                </div>
              )}

              {/* Contoh Pertanyaan Siap Klik */}
              {messages.length <= 2 && !isLoading && (
                <div className="space-y-2.5 pt-2 text-left">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-teks-sekunder">
                    Pertanyaan cepat
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {CONTOH_PERTANYAAN.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void submitQuestion(q)}
                        className="inline-flex min-h-sentuh items-center rounded-pill bg-latar-kartu px-4 py-2 text-left text-xs font-semibold text-teks shadow-kartu transition-colors duration-lembut hover:bg-primer-lembut hover:text-primer-teks"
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
              className="flex items-center gap-2 border-t border-batas-halus bg-latar-kartu p-3"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Tulis pertanyaan seputar kebun..."
                maxLength={1000}
                disabled={isLoading}
                className="min-h-sentuh flex-1 rounded-pill border border-batas bg-latar-lembut px-4 py-2 text-xs text-teks placeholder:text-teks-sekunder focus:border-primer focus:outline-none sm:text-sm"
              />
              <button
                type="submit"
                disabled={isLoading || !input.trim()}
                aria-label="Kirim pertanyaan"
                className="inline-flex min-h-sentuh min-w-sentuh shrink-0 items-center justify-center rounded-full bg-primer text-teks-terbalik shadow-kartu transition-colors duration-lembut hover:bg-primer-hover disabled:cursor-not-allowed disabled:opacity-50"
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
