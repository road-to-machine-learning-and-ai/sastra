import { useState } from "react";
import { Check, Copy, ThumbsDown, ThumbsUp } from "lucide-react";
import { cn } from "../../lib/utils";

export function FeedbackButtons() {
  const [feedback, setFeedback] = useState<"up" | "down" | null>(null);

  return (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        onClick={() => setFeedback(feedback === "up" ? null : "up")}
        className={cn(
          "inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs transition-colors hover:bg-raised hover:text-stone-100",
          feedback === "up" && "text-emerald-400 bg-emerald-500/10",
        )}
        aria-label="Helpful response"
      >
        <ThumbsUp
          className={cn("h-3 w-3", feedback === "up" && "fill-current")}
        />
      </button>
      <button
        type="button"
        onClick={() => setFeedback(feedback === "down" ? null : "down")}
        className={cn(
          "inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs transition-colors hover:bg-raised hover:text-stone-100",
          feedback === "down" && "text-destructive bg-destructive/10",
        )}
        aria-label="Not helpful response"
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
      className="inline-flex h-9 sm:h-7 min-w-9 sm:min-w-0 justify-center items-center gap-1 rounded-lg px-2 text-xs font-medium text-stone-400 transition-colors hover:bg-raised hover:text-stone-100"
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
