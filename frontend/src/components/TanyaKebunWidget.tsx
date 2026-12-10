"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bot,
  MessageCircle,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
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
      text: "Halo! Saya Tanya Kebun, asisten informasi agrowisata PD Agro Selaparang. Silakan tanya seputar hidroponik atau pilih contoh pertanyaan di bawah ini.",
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
      const botMsg: ChatBubble = {
        id: `a_${Date.now()}`,
        role: "assistant",
        text: reply.response,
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
      {/* Tombol mengambang di pojok kanan bawah */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Buka asisten chat Tanya Kebun"
          className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2.5 rounded-full bg-kebun-600 px-4 py-3 text-sm font-bold text-white shadow-lg ring-4 ring-white transition-all hover:scale-105 hover:bg-kebun-700"
        >
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
          <span>Tanya Kebun</span>
        </button>
      )}

      {/* Panel Chat Responsif Mobile-First */}
      {isOpen && (
        <aside
          aria-label="Asisten Chat Tanya Kebun"
          className="fixed inset-x-3 bottom-3 z-50 flex h-[min(78vh,600px)] flex-col overflow-hidden rounded-3xl border border-kebun-200 bg-white shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[400px]"
        >
          {/* Header Chat */}
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-kebun-700 to-kebun-600 px-4 py-3.5 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Sprout className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-sm font-bold text-white">Tanya Kebun</h2>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold">
                    {activeMode}
                  </span>
                </div>
                <p className="truncate text-[11px] text-kebun-100">
                  Asisten Edukasi Agrowisata
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleReset}
                title="Mulai percakapan baru"
                aria-label="Mulai percakapan baru"
                className="rounded-lg p-1.5 text-kebun-100 transition-colors hover:bg-white/15 hover:text-white"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Tutup chat Tanya Kebun"
                className="rounded-lg p-1.5 text-kebun-100 transition-colors hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Area Pesan */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-kebun-50/40 p-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed sm:text-sm ${
                    msg.role === "user"
                      ? "rounded-br-sm bg-kebun-600 text-white"
                      : msg.role === "error"
                        ? "rounded-bl-sm border border-amber-200 bg-amber-50 text-amber-900"
                        : "rounded-bl-sm border border-kebun-200 bg-white text-kebun-950 shadow-sm"
                  }`}
                >
                  {msg.role === "assistant" && (
                    <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-bold text-kebun-700">
                      <span className="flex items-center gap-1">
                        <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Tanya Kebun</span>
                      </span>
                      {msg.blockedByLayer && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                          Guardrail
                        </span>
                      )}
                    </div>
                  )}
                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  {msg.meta && (
                    <p className="mt-1 text-[10px] text-kebun-600">{msg.meta}</p>
                  )}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm border border-kebun-200 bg-white px-3.5 py-2.5 text-xs text-kebun-700 shadow-sm">
                  Tanya Kebun sedang menyiapkan jawaban...
                </div>
              </div>
            )}

            {/* Contoh Pertanyaan Siap Klik */}
            {messages.length <= 2 && !isLoading && (
              <div className="space-y-2 pt-1">
                <p className="flex items-center gap-1 text-[11px] font-semibold text-kebun-700">
                  <Sparkles className="h-3.5 w-3.5 text-kebun-600" aria-hidden="true" />
                  Contoh pertanyaan siap klik:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {CONTOH_PERTANYAAN.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void submitQuestion(q)}
                      className="rounded-xl border border-kebun-200 bg-white px-3 py-1.5 text-left text-xs font-medium text-kebun-800 transition-colors hover:border-kebun-400 hover:bg-kebun-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div ref={listEndRef} />
          </div>

          {/* Form Input Chat */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitQuestion(input);
            }}
            className="flex items-center gap-2 border-t border-kebun-200 bg-white p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Tulis pertanyaan tentang kebun..."
              maxLength={1000}
              disabled={isLoading}
              className="flex-1 rounded-xl border border-kebun-200 bg-kebun-50/50 px-3.5 py-2.5 text-xs text-kebun-950 placeholder:text-kebun-600/70 focus:border-kebun-500 focus:bg-white focus:outline-none sm:text-sm"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              aria-label="Kirim pertanyaan"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-kebun-600 text-white transition-colors hover:bg-kebun-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </aside>
      )}
    </>
  );
}
