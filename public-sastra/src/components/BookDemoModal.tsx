import React, { createContext, useContext, useState, useCallback } from "react";
import { X, ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";

interface BookDemoContextType {
  open: () => void;
}

const BookDemoContext = createContext<BookDemoContextType | undefined>(undefined);

export function useBookDemo() {
  const ctx = useContext(BookDemoContext);
  if (!ctx) throw new Error("useBookDemo must be used within a BookDemoProvider");
  return ctx;
}

export function BookDemoProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const open = useCallback(() => setIsOpen(true), []);
  return (
    <BookDemoContext.Provider value={{ open }}>
      {children}
      {isOpen && <BookDemoModal onClose={() => setIsOpen(false)} />}
    </BookDemoContext.Provider>
  );
}

function BookDemoModal({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage();
  const f = t.demoForm;
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status === "submitting") return;
    setStatus("submitting");
    try {
      const res = await fetch("/api/demo/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, message }),
      });
      if (!res.ok) throw new Error("request failed");
      setStatus("success");
    } catch {
      setStatus("error");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative w-full max-w-md rounded-3xl border border-gold/30 bg-[linear-gradient(140deg,#1b140c_0%,#120d08_100%)] p-7 sm:p-8 shadow-2xl shadow-black/60 animate-fade-in-up"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-stone-400 hover:text-gold hover:bg-white/5 transition-colors cursor-pointer"
          aria-label={f.close}
        >
          <X className="h-5 w-5" />
        </button>

        {status === "success" ? (
          <div className="py-6 text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-400" strokeWidth={1.5} />
            <h3 className="mt-4 font-heading text-2xl font-bold text-stone-50">{f.successTitle}</h3>
            <p className="mt-2 font-khmer text-sm leading-7 text-stone-300">{f.successBody}</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#f4cd60] to-[#d58a16] px-6 py-3 text-sm font-bold text-[#1b1205] cursor-pointer"
            >
              {f.close}
            </button>
          </div>
        ) : (
          <>
            <h3 className="font-heading text-2xl font-bold text-stone-50">{f.title}</h3>
            <p className="mt-2 font-khmer text-sm leading-7 text-stone-400">{f.subtitle}</p>

            <form onSubmit={submit} className="mt-6 space-y-4 font-khmer">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-stone-300">{f.name}</label>
                <input
                  required
                  minLength={2}
                  maxLength={128}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={f.namePlaceholder}
                  className="w-full rounded-xl border border-[#3C301D] bg-[#0e0b07] px-4 py-2.5 text-sm text-stone-100 placeholder-stone-600 outline-none focus:border-gold/60 transition-colors"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-stone-300">{f.email}</label>
                <input
                  required
                  type="email"
                  maxLength={128}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={f.emailPlaceholder}
                  className="w-full rounded-xl border border-[#3C301D] bg-[#0e0b07] px-4 py-2.5 text-sm text-stone-100 placeholder-stone-600 outline-none focus:border-gold/60 transition-colors"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-stone-300">{f.message}</label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={f.messagePlaceholder}
                  className="w-full resize-none rounded-xl border border-[#3C301D] bg-[#0e0b07] px-4 py-2.5 text-sm text-stone-100 placeholder-stone-600 outline-none focus:border-gold/60 transition-colors"
                />
              </div>

              {status === "error" && (
                <p className="text-xs text-red-400">{f.errorGeneric}</p>
              )}

              <button
                type="submit"
                disabled={status === "submitting"}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f4cd60] to-[#d58a16] px-6 py-3 text-sm font-bold text-[#1b1205] shadow-lg shadow-amber-700/20 transition-transform hover:-translate-y-0.5 disabled:opacity-60 disabled:hover:translate-y-0 cursor-pointer"
              >
                {status === "submitting" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {f.submitting}
                  </>
                ) : (
                  <>
                    {f.submit}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}