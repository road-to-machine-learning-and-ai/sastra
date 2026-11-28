import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import { ExternalLink } from "lucide-react";
import { cn } from "../../lib/utils";
import { KbachCorner } from "../KhmerOrnaments";
import { CodeBlock } from "./CodeBlock";
import { contentNeedsMath, useMathPlugins } from "./useMathPlugins";

/**
 * Markdown body of an assistant message. KaTeX (remark-math + rehype-katex + its CSS) is
 * fetched on demand the first time a message contains math syntax; until then — and for
 * content without math, where the output is identical — only GFM + line breaks run.
 */
export function MarkdownContent({ content }: { content: string }) {
  const math = useMathPlugins(contentNeedsMath(content));

  return (
    <ReactMarkdown
      remarkPlugins={math ? [remarkGfm, math.remarkMath, remarkBreaks] : [remarkGfm, remarkBreaks]}
      rehypePlugins={math ? [[math.rehypeKatex, { throwOnError: false, strict: false }]] : []}
      components={{
        p({ children }) {
          return (
            <p className="my-3.5 first:mt-0 last:mb-0 leading-[1.85] text-stone-900 dark:text-stone-100 text-[15.5px] sm:text-[16.5px] font-normal tracking-normal">
              {children}
            </p>
          );
        },
        ul({ children }) {
          return (
            <ul className="my-3.5 ml-5 list-disc space-y-2 text-stone-900 dark:text-stone-100 marker:text-amber-600 dark:marker:text-gold">
              {children}
            </ul>
          );
        },
        ol({ children }) {
          return (
            <ol className="my-3.5 ml-5 list-decimal space-y-2 text-stone-900 dark:text-stone-100 marker:text-amber-600 dark:marker:text-gold">
              {children}
            </ol>
          );
        },
        li({ children }) {
          return <li className="leading-[1.8] text-stone-900 dark:text-stone-100 text-[15.5px] sm:text-[16.5px] font-normal">{children}</li>;
        },
        h1({ children }) {
          return (
            <h1 className="mb-3.5 mt-6 font-heading text-xl sm:text-2xl font-bold text-amber-800 dark:text-[#FCD34D] first:mt-0 tracking-normal leading-[1.35] flex items-center gap-2">
              {children}
            </h1>
          );
        },
        h2({ children }) {
          return (
            <h2 className="mb-3 mt-5 font-heading text-lg sm:text-xl font-semibold text-amber-800 dark:text-[#FCD34D] first:mt-0 tracking-normal leading-[1.4] flex items-center gap-2">
              {children}
            </h2>
          );
        },
        h3({ children }) {
          return (
            <h3 className="mb-2 mt-4 font-heading text-base sm:text-lg font-semibold text-amber-800 dark:text-[#FCD34D] first:mt-0 tracking-normal leading-[1.45]">
              {children}
            </h3>
          );
        },
        strong({ children }) {
          return (
            <strong className="font-bold text-black dark:text-white">
              {children}
            </strong>
          );
        },
        blockquote({ children }) {
          return (
            <div className="relative my-4 rounded-2xl border border-amber-600/40 bg-gradient-to-r from-raised/40 via-raised/40 to-surface/40 p-4 sm:p-5 shadow-xl shadow-black/40 backdrop-blur-sm overflow-hidden">
              {/* Corner Ornaments */}
              <div className="absolute top-1.5 left-1.5 text-gold/70 pointer-events-none">
                <KbachCorner className="h-4 w-4" />
              </div>
              <div className="absolute top-1.5 right-1.5 rotate-90 text-gold/70 pointer-events-none">
                <KbachCorner className="h-4 w-4" />
              </div>
              <div className="absolute bottom-1.5 left-1.5 -rotate-90 text-gold/70 pointer-events-none">
                <KbachCorner className="h-4 w-4" />
              </div>
              <div className="absolute bottom-1.5 right-1.5 rotate-180 text-gold/70 pointer-events-none">
                <KbachCorner className="h-4 w-4" />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="text-center sm:text-left flex-1 font-khmer italic text-[#F5D77F] text-xs sm:text-sm leading-relaxed px-2">
                  {children}
                </div>
                <div className="hidden sm:block shrink-0 h-16 w-16 opacity-80 filter drop-shadow">
                  <img
                    src="/src/assets/images/bayon-head.png"
                    alt="Bayon Buddha Head"
                    className="h-full w-full object-contain"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                </div>
              </div>
            </div>
          );
        },
        hr() {
          return <hr className="my-4 border-t border-line-strong/80" />;
        },
        table({ children }) {
          return (
            <div className="my-4 overflow-x-auto rounded-xl border border-line-strong/70 bg-basalt/40">
              <table className="!my-0 w-full text-left text-xs sm:text-sm border-collapse font-khmer">
                {children}
              </table>
            </div>
          );
        },
        th({ children }) {
          return (
            <th className="border-b border-line/80 bg-raised/70 px-4 py-2.5 font-bold text-[#E5C058]">
              {children}
            </th>
          );
        },
        td({ children }) {
          return (
            <td className="border-b border-raised/60 px-4 py-2.5 text-stone-200 hover:bg-gold/5 transition-colors">
              {children}
            </td>
          );
        },
        code({ className, children, ...props }) {
          const codeStr = String(children).replace(/\n$/, "");
          const match = /language-(\w+)/.exec(className || "");
          if (match || codeStr.includes("\n")) {
            return (
              <CodeBlock
                code={codeStr}
                language={match?.[1] ?? ""}
              />
            );
          }
          return (
            <code
              className={cn(
                "rounded-md bg-amber-100 dark:bg-raised px-2 py-0.5 font-mono text-[13px] text-amber-950 dark:text-[#FDE047] font-bold border border-amber-300/80 dark:border-line-strong",
                className,
              )}
              {...props}
            >
              {children}
            </code>
          );
        },
        pre({ children }) {
          return <>{children}</>;
        },
        a({ href, children }) {
          return (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-amber-700 dark:text-[#FCD34D] font-bold underline underline-offset-4 hover:opacity-80"
            >
              {children}
              <ExternalLink className="inline h-3 w-3 ml-0.5" />
            </a>
          );
        },
        img({ src, alt }) {
          if (!src) return null;
          return (
            <span className="my-4 block overflow-hidden rounded-xl border border-line-strong/70 bg-basalt/40">
              <a href={src} target="_blank" rel="noopener noreferrer" className="group block">
                <img
                  src={src}
                  alt={alt || ""}
                  loading="lazy"
                  className="mx-auto max-h-[420px] w-auto max-w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                />
              </a>
            </span>
          );
        },
      }}
    >
      {content}
    </ReactMarkdown>
  );
}
