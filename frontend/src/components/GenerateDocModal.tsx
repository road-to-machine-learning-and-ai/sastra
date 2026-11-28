import { useEffect, useRef, useState } from "react";
import {
  X,
  FileText,
  FileType,
  FileCode,
  Download,
  Loader2,
  Sparkles,
  Check,
  ArrowRight,
  FolderOpen,
} from "lucide-react";
import { API_BASE, authHeaders } from "../config/api";
import { useTranslation } from "../i18n/useTranslation";
import { navigate } from "../lib/route";

interface DocMeta {
  id: string;
  title: string;
  format: string;
  filename: string;
  size_formatted?: string;
  download_url: string;
}

interface GenerateDocModalProps {
  open: boolean;
  onClose: () => void;
  onGenerated?: (doc: DocMeta) => void;
}

const FORMATS = [
  { value: "pdf", label: "PDF", icon: FileText, desc: "Polished, print-ready" },
  { value: "docx", label: "Word", icon: FileType, desc: "Editable document" },
  { value: "md", label: "Markdown", icon: FileCode, desc: "Plain text / docs" },
] as const;

export function GenerateDocModal({ open, onClose, onGenerated }: GenerateDocModalProps) {
  const { t } = useTranslation();
  const [prompt, setPrompt] = useState("");
  const [format, setFormat] = useState("pdf");
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [doc, setDoc] = useState<DocMeta | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    // Focus the prompt after the modal animates in.
    const id = setTimeout(() => textareaRef.current?.focus(), 60);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      clearTimeout(id);
    };
  }, [open, onClose]);

  if (!open) return null;

  const reset = () => {
    setStatus("idle");
    setError("");
    setDoc(null);
    setPrompt("");
    setTimeout(() => textareaRef.current?.focus(), 60);
  };

  const generate = async () => {
    const text = prompt.trim();
    if (text.length < 10 || status === "loading") return;
    setStatus("loading");
    setError("");
    setDoc(null);
    try {
      const res = await fetch(`${API_BASE}/api/documents/generate-from-prompt`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ prompt: text, format, response_language: "auto" }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.detail || `Generation failed (${res.status})`);
      }
      const meta = (await res.json()) as DocMeta;
      setDoc(meta);
      setStatus("done");
      onGenerated?.(meta);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation failed.");
      setStatus("error");
    }
  };

  const download = async () => {
    if (!doc) return;
    const res = await fetch(`${API_BASE}${doc.download_url}`, { headers: authHeaders() });
    if (!res.ok) return;
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", doc.filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      generate();
    }
  };

  const applyExample = (text: string) => {
    setPrompt(text);
    textareaRef.current?.focus();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-gold/30 bg-panel dark:bg-[linear-gradient(140deg,#1b140c_0%,#120d08_100%)] shadow-2xl shadow-black/20 dark:shadow-black/60 animate-fade-in-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Gold top accent */}
        <div className="h-1 w-full bg-gradient-to-r from-transparent via-gold/70 to-transparent" />

        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 rounded-lg p-1.5 text-stone-500 dark:text-stone-400 transition-colors hover:bg-raised hover:text-amber-700 dark:hover:bg-white/5 dark:hover:text-gold cursor-pointer"
          aria-label={t.docGen.close}
        >
          <X className="h-5 w-5" />
        </button>

        {status === "done" && doc ? (
          <div className="px-6 py-8 text-center sm:px-7">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shadow-lg shadow-emerald-500/10">
              <Check className="h-8 w-8" strokeWidth={2.5} />
            </div>
            <h3 className="mt-5 font-heading text-xl font-bold text-stone-900 dark:text-stone-50">{doc.title}</h3>
            <p className="mt-1.5 inline-flex items-center gap-2 rounded-full border border-line-strong/70 bg-surface/70 px-3 py-1 font-mono text-[11px] text-stone-600 dark:text-stone-400">
              <span className="font-bold uppercase text-amber-700 dark:text-gold">{doc.format}</span>
              {doc.size_formatted && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{doc.size_formatted}</span>
                </>
              )}
            </p>
            <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={download}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f4cd60] to-[#d58a16] px-6 py-3 text-sm font-bold text-[#1b1205] shadow-lg shadow-amber-700/20 transition-transform hover:-translate-y-0.5 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                {t.docGen.download}
              </button>
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface dark:border-[#3C301D] dark:bg-[#16120C] px-6 py-3 text-sm font-semibold text-stone-800 dark:text-stone-200 cursor-pointer transition-colors hover:border-gold/40 hover:text-amber-700 dark:hover:text-gold"
              >
                {t.docGen.again}
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate({ name: "files", folderId: "generated" });
              }}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-gold/90 underline-offset-2 hover:text-amber-800 dark:hover:text-gold hover:underline cursor-pointer"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              {t.docGen.viewInFiles}
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <div className="px-6 py-6 sm:px-7">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-gold to-amber-700 text-black shadow-md">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-heading text-lg font-bold text-amber-700 dark:text-gold-gradient">{t.docGen.title}</h3>
                <p className="text-[11px] text-stone-600 dark:text-stone-500">{t.docGen.subtitle}</p>
              </div>
            </div>

            <div className="mt-5 space-y-5">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="docgen-prompt" className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    {t.docGen.prompt}
                  </label>
                  <span className="font-mono text-[10px] text-stone-500 dark:text-stone-600">{prompt.length}/2000</span>
                </div>
                <textarea
                  id="docgen-prompt"
                  ref={textareaRef}
                  rows={4}
                  maxLength={2000}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={onKeyDown}
                  placeholder={t.docGen.promptPlaceholder}
                  className="w-full resize-none rounded-xl border border-line-strong bg-basalt dark:border-[#3C301D] dark:bg-[#0e0b07] px-4 py-3 text-sm leading-relaxed text-stone-900 dark:text-stone-100 outline-none placeholder-stone-400 dark:placeholder-stone-600 transition-colors focus:border-gold/60 focus:ring-2 focus:ring-gold/15"
                />

                {/* Example chips */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-medium text-stone-600 dark:text-stone-500">{t.docGen.examples}</span>
                  {[t.docGen.example1, t.docGen.example2].map((ex, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => applyExample(ex)}
                      className="rounded-full border border-line-strong/70 px-2.5 py-1 text-[10.5px] text-stone-600 dark:text-stone-400 transition-colors hover:border-gold/50 hover:text-amber-700 dark:hover:text-gold cursor-pointer"
                    >
                      {i === 0 ? "📊" : "📝"} {ex.length > 42 ? ex.slice(0, 42) + "…" : ex}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold text-stone-700 dark:text-stone-300">{t.docGen.format}</label>
                <div className="grid grid-cols-3 gap-2">
                  {FORMATS.map((f) => {
                    const Icon = f.icon;
                    const active = format === f.value;
                    return (
                      <button
                        key={f.value}
                        type="button"
                        onClick={() => setFormat(f.value)}
                        className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-3 cursor-pointer transition-all ${
                          active
                            ? "border-gold/60 bg-gold/15 text-amber-800 dark:text-gold shadow-sm"
                            : "border-line bg-surface dark:border-[#3C301D] dark:bg-[#0e0b07] text-stone-700 dark:text-stone-400 hover:border-gold/40"
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                        <span className="text-[11px] font-bold uppercase">{f.label}</span>
                        <span className="text-[9px] leading-tight text-stone-500">{f.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {status === "error" && (
                <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
                  {error || t.docGen.error}
                </p>
              )}

              <button
                type="button"
                onClick={generate}
                disabled={prompt.trim().length < 10 || status === "loading"}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f4cd60] to-[#d58a16] px-6 py-3.5 text-sm font-bold text-[#1b1205] shadow-lg shadow-amber-700/20 transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 cursor-pointer"
              >
                {status === "loading" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t.docGen.generating}
                  </>
                ) : (
                  <>
                    <FileText className="h-4 w-4" />
                    {t.docGen.generate}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              {status === "loading" && (
                <p className="text-center text-[11px] text-stone-500">{t.docGen.drafting}</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}