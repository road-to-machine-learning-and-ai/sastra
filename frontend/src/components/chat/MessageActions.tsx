import { useState } from "react";
import { Check, Copy, Download, Share2, ThumbsDown, ThumbsUp } from "lucide-react";
import { cn } from "../../lib/utils";

export function FeedbackButtons({ messageId }: { messageId: string }) {
  const storageKey = `sastra-response-feedback:${messageId}`;
  const [feedback, setFeedback] = useState<"up" | "down" | null>(() => {
    try { const value = localStorage.getItem(storageKey); return value === "up" || value === "down" ? value : null; } catch { return null; }
  });
  const choose = (value: "up" | "down") => {
    const next = feedback === value ? null : value;
    setFeedback(next);
    try { if (next) localStorage.setItem(storageKey, next); else localStorage.removeItem(storageKey); } catch { /* storage unavailable */ }
  };

  return (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        onClick={() => choose("up")}
        className={cn(
          "inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs transition-colors hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100",
          feedback === "up" && "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10",
        )}
        aria-label="Helpful response"
        title="Mark helpful on this device"
        aria-pressed={feedback === "up"}
      >
        <ThumbsUp
          className={cn("h-3 w-3", feedback === "up" && "fill-current")}
        />
      </button>
      <button
        type="button"
        onClick={() => choose("down")}
        className={cn(
          "inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs transition-colors hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100",
          feedback === "down" && "text-destructive bg-destructive/10",
        )}
        aria-label="Not helpful response"
        title="Mark unhelpful on this device"
        aria-pressed={feedback === "down"}
      >
        <ThumbsDown
          className={cn("h-3 w-3", feedback === "down" && "fill-current")}
        />
      </button>
    </div>
  );
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      } catch {
        /* noop */
      }
      document.body.removeChild(ta);
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex h-9 sm:h-7 min-w-9 sm:min-w-0 justify-center items-center gap-1 rounded-lg px-2 text-xs font-medium text-stone-600 dark:text-stone-400 transition-colors hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100"
      aria-label="Copy message"
      title="Copy"
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 text-emerald-400" />
          <span className="hidden sm:inline text-emerald-400 font-medium">Copied</span>
        </>
      ) : (
        <>
          <Copy className="h-3 w-3" />
          <span className="hidden sm:inline">Copy</span>
        </>
      )}
    </button>
  );
}

export function DownloadTextButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "sastra-response.txt";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDone(true);
    window.setTimeout(() => setDone(false), 1500);
  };
  return <button type="button" onClick={download} aria-label="Download response" title={done ? "Downloaded" : "Download response"} className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-600 dark:text-[#A3AA9E] hover:bg-raised hover:text-stone-900 dark:hover:text-[#F5F3EA]">{done ? <Check className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}</button>;
}

export function ShareResponseButton({ text }: { text: string }) {
  const share = async () => {
    if (!navigator.share) return;
    try { await navigator.share({ title: "Sastra AI response", text }); } catch { /* dismissed */ }
  };
  if (typeof navigator === "undefined" || !navigator.share) return null;
  return <button type="button" onClick={() => void share()} aria-label="Share response" title="Share response" className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-600 dark:text-[#A3AA9E] hover:bg-raised hover:text-stone-900 dark:hover:text-[#F5F3EA]"><Share2 className="h-3.5 w-3.5" /></button>;
}
