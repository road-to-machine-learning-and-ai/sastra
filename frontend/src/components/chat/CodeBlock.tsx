import { useCallback, useState } from "react";
import { Check, Copy } from "lucide-react";
import { highlightTokens } from "./syntaxHighlight";

/** Transparent Glassmorphic Code Block with Modern Real-Coding Platform Multi-Color Syntax */
export function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = code;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  }, [code]);

  return (
    <div className="group/code relative my-4 overflow-hidden rounded-2xl border border-white/10 dark:border-white/15 bg-black/40 dark:bg-black/40 backdrop-blur-xl shadow-2xl shadow-black/40 first:mt-0 last:mb-0 transition-all hover:border-white/20">
      {/* Header Bar */}
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.04] backdrop-blur-md px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          {/* macOS 3-dot window controls for authentic IDE aesthetic */}
          <div className="flex items-center gap-1.5 mr-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F56]/90 border border-[#E0443E]/60 shadow-sm" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#FFBD2E]/90 border border-[#DEA123]/60 shadow-sm" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#27C93F]/90 border border-[#1AAB29]/60 shadow-sm" />
          </div>
          <span className="font-mono text-[11px] font-bold text-amber-300 uppercase tracking-wider pl-1">
            {language || "code"}
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] hover:bg-white/[0.14] px-2.5 py-1 text-[11px] font-semibold text-stone-200 backdrop-blur-sm transition-all hover:text-white cursor-pointer active:scale-95"
          aria-label="Copy code snippet"
          title="Copy code"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span className="text-emerald-400 font-semibold">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      {/* Code Text with Transparent Glass & Multi-Color IDE Syntax */}
      <pre className="!my-0 !border-0 !rounded-none overflow-x-auto p-4 sm:p-5 font-mono text-[13.5px] leading-relaxed bg-transparent text-[#E6EDF3] scrollbar-thin selection:bg-amber-500/30">
        <code className="!bg-transparent !p-0 !text-[#E6EDF3] font-mono">
          {highlightTokens(code, language)}
        </code>
      </pre>
    </div>
  );
}
