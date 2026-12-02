import { useCallback, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { highlightTokens } from "./syntaxHighlight";

/** Transparent Glassmorphic Code Block with Modern Real-Coding Platform Multi-Color Syntax */
/** `action`: an extra button for the header (e.g. "Open in Code Lab" in lessons). */
export function CodeBlock({ code, language, action }: { code: string; language: string; action?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const [lineNumbers, setLineNumbers] = useState(false);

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
    <div className="group/code relative my-4 overflow-hidden rounded-xl border border-[#343D30] bg-[#111510] first:mt-0 last:mb-0">
      {/* Header Bar */}
      <div className="flex items-center justify-between border-b border-[#343D30] bg-[#1D241C] px-4 py-2">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[11px] font-medium text-[#A3AA9E] uppercase tracking-wide">
            {language || "code"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {action}
          <button type="button" onClick={() => setLineNumbers((value) => !value)} aria-pressed={lineNumbers} className="rounded px-2 py-1 text-[11px] text-[#A3AA9E] hover:bg-[#252D23] hover:text-[#F5F3EA]" title="Toggle line numbers">Lines</button>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium text-[#A3AA9E] hover:bg-[#252D23] hover:text-[#F5F3EA] cursor-pointer"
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
      </div>

      {/* Code Text with Transparent Glass & Multi-Color IDE Syntax */}
      <pre className="!my-0 !border-0 !rounded-none overflow-x-auto p-4 font-mono text-[13px] leading-6 bg-transparent text-[#E6EDF3] scrollbar-thin">
        {lineNumbers && <span aria-hidden="true" className="float-left mr-4 select-none border-r border-[#343D30] pr-3 text-right text-[#7E887A]">{code.split("\n").map((_, index) => index + 1).join("\n")}</span>}
        <code className="!bg-transparent !p-0 !text-[#E6EDF3] font-mono">
          {highlightTokens(code, language)}
        </code>
      </pre>
    </div>
  );
}
