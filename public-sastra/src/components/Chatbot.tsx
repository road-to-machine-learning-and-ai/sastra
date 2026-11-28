import { useEffect, useRef, useState } from "react";
import { MessageCircle, X, Send, Sparkles } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const GUEST_TOKEN_KEY = "sastra_public_guest_token";
const POPUP_SEEN_KEY = "sastra_public_chatbot_greeted";

function getGuestToken(): string | null {
  try {
    return localStorage.getItem(GUEST_TOKEN_KEY);
  } catch {
    return null;
  }
}

function storeGuestToken(token: string) {
  try {
    localStorage.setItem(GUEST_TOKEN_KEY, token);
  } catch {
    /* noop */
  }
}

async function ensureGuestToken(): Promise<string> {
  const existing = getGuestToken();
  if (existing) return existing;
  const res = await fetch("/api/auth/guest", { method: "POST" });
  if (!res.ok) throw new Error("guest login failed");
  const data = await res.json();
  storeGuestToken(data.access_token);
  return data.access_token as string;
}

export function Chatbot() {
  const { t, language } = useLanguage();
  const c = t.chatbot;
  const [isOpen, setIsOpen] = useState(false);
  const [greeting, setGreeting] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const sessionIdRef = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // First-visit popup: greet once per browser.
  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(POPUP_SEEN_KEY) === "1";
    } catch {
      /* noop */
    }
    if (!seen) {
      setGreeting(true);
      try {
        localStorage.setItem(POPUP_SEEN_KEY, "1");
      } catch {
        /* noop */
      }
    }
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", content: text }]);
    setMessages((m) => [...m, { role: "assistant", content: "" }]);
    setBusy(true);
    try {
      const token = await ensureGuestToken();
      const res = await fetch("/api/chat/stream", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: text,
          session_id: sessionIdRef.current ?? undefined,
          response_language: language === "km" ? "km" : "en",
        }),
      });
      if (!res.ok || !res.body) throw new Error("stream failed");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          const line = frame.replace(/^data:\s*/, "").trim();
          if (!line) continue;
          let evt: Record<string, unknown>;
          try {
            evt = JSON.parse(line);
          } catch {
            continue;
          }
          if (evt.session_id) sessionIdRef.current = evt.session_id as string;
          if (typeof evt.content === "string") {
            setMessages((m) => {
              const copy = [...m];
              const last = copy[copy.length - 1];
              if (last && last.role === "assistant") {
                copy[copy.length - 1] = { ...last, content: last.content + (evt.content as string) };
              }
              return copy;
            });
          }
          if (evt.error) {
            setMessages((m) => {
              const copy = [...m];
              copy[copy.length - 1] = { role: "assistant", content: c.error };
              return copy;
            });
          }
        }
      }
    } catch {
      setMessages((m) => {
        const copy = [...m];
        if (copy[copy.length - 1]?.role === "assistant" && !copy[copy.length - 1].content) {
          copy[copy.length - 1] = { role: "assistant", content: c.error };
        }
        return copy;
      });
    } finally {
      setBusy(false);
    }
  };

  const openChat = () => {
    setGreeting(false);
    setIsOpen(true);
  };

  return (
    <>
      {/* First-visit greeting popup */}
      {greeting && (
        <div className="fixed bottom-24 right-4 z-[90] w-[300px] max-w-[calc(100vw-2rem)] rounded-2xl border border-gold/40 bg-[#14100C] p-5 shadow-2xl shadow-black/60 animate-fade-in-up sm:right-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-gold to-amber-700 text-black">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <p className="font-heading text-sm font-bold text-gold-gradient">{c.title}</p>
              <p className="mt-1 font-khmer text-sm leading-relaxed text-stone-200">{c.welcome}</p>
            </div>
            <button
              type="button"
              onClick={() => setGreeting(false)}
              className="text-stone-500 hover:text-gold cursor-pointer"
              aria-label={c.close}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={openChat}
            className="mt-4 w-full rounded-xl bg-gradient-to-r from-gold to-amber-700 py-2.5 text-sm font-bold text-black cursor-pointer hover:brightness-110 transition-all"
          >
            {c.open}
          </button>
        </div>
      )}

      {/* Chat window */}
      {isOpen && (
        <div className="fixed bottom-24 right-4 z-[95] flex h-[460px] w-[360px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-3xl border border-gold/30 bg-[linear-gradient(160deg,#15100b_0%,#0d0a07_100%)] shadow-2xl shadow-black/70 animate-fade-in-up sm:right-6">
          <div className="flex items-center justify-between border-b border-[#2A2114] bg-[#120E09] px-4 py-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-gold to-amber-700 text-black">
                <Sparkles className="h-4 w-4" />
              </div>
              <span className="font-heading text-sm font-bold text-gold-gradient">{c.title}</span>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded-lg p-1 text-stone-400 hover:text-gold hover:bg-white/5 cursor-pointer"
              aria-label={c.close}
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            <div className="flex gap-2">
              <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-[#1E1810] px-3.5 py-2.5 font-khmer text-sm leading-relaxed text-stone-100">
                {c.welcome}
              </div>
            </div>
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 font-khmer text-sm leading-relaxed ${
                    m.role === "user"
                      ? "rounded-tr-sm bg-gradient-to-r from-gold to-amber-700 text-black"
                      : "rounded-tl-sm bg-[#1E1810] text-stone-100"
                  }`}
                >
                  {m.content || (busy && i === messages.length - 1 ? c.thinking : "")}
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
            className="flex items-center gap-2 border-t border-[#2A2114] bg-[#120E09] p-3"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={c.placeholder}
              className="flex-1 rounded-xl border border-[#3C301D] bg-[#0e0b07] px-3.5 py-2.5 font-khmer text-sm text-stone-100 placeholder-stone-600 outline-none focus:border-gold/60 transition-colors"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-gold to-amber-700 text-black cursor-pointer hover:brightness-110 disabled:opacity-50 disabled:hover:brightness-100 transition-all"
              aria-label={c.send}
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating toggle */}
      {!isOpen && (
        <button
          type="button"
          onClick={openChat}
          className="fixed bottom-6 right-4 z-[96] flex h-14 w-14 items-center justify-center rounded-full border border-gold/50 bg-gradient-to-br from-gold to-amber-700 text-black shadow-lg shadow-gold/30 cursor-pointer hover:scale-105 transition-transform sm:right-6"
          aria-label={c.open}
        >
          <MessageCircle className="h-6 w-6" />
        </button>
      )}
    </>
  );
}