/** The Code Lab's panels: Explorer, the bottom panel (Output, Input, Preview), Exercise, Sastra AI and My projects. */
import { useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import {
  Check, ChevronDown, CircleCheck, CircleX, FilePlus2, FileText, Lightbulb, Loader2, Maximize2, Minimize2, Pencil, Send, Sparkles, Square,
  Trash2, X,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { fmt, navigate } from "../../lib/route";
import { MarkdownContent } from "../../components/chat/MarkdownContent";
import type { TranslationSchema } from "../../i18n/translations";
import { useDeleteProjectMutation, useListProjectsQuery, type CodeFile, type Exercise } from "./codeLabApi";
import { extension, isValidName } from "./files";
import type { CheckResult, OutputKind } from "./protocol";
import type { RunResult } from "./runners";

export type T = TranslationSchema["codeLab"];

/** A small mark for a file's type, like the ones in VS Code's explorer. */
export function FileBadge({ path, className }: { path: string; className?: string }) {
  const ext = extension(path);
  const mark: Record<string, [string, string]> = {
    ".py": ["py", "text-sky-500"],
    ".js": ["JS", "text-yellow-500"],
    ".html": ["<>", "text-orange-500"],
    ".css": ["#", "text-indigo-400"],
    ".json": ["{}", "text-amber-500"],
    ".md": ["M", "text-sky-400"],
  };
  const m = mark[ext];
  if (!m) return <FileText className={cn("h-3.5 w-3.5 shrink-0 text-stone-400", className)} aria-hidden="true" />;
  return <span aria-hidden="true" className={cn("w-4 shrink-0 text-center font-mono text-[10px] font-bold leading-none", m[1], className)}>{m[0]}</span>;
}

/* ───────── Explorer ───────── */

export function Explorer({ t, title, files, active, onOpen, onCreate, onRename, onDelete }: {
  t: T;
  title: string;
  files: CodeFile[];
  active: string | null;
  onOpen(path: string): void;
  onCreate(path: string): void;
  onRename(from: string, to: string): void;
  onDelete(path: string): void;
}) {
  const [creating, setCreating] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ from: string; value: string } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const problem = (name: string, except?: string) => {
    if (!isValidName(name)) return t.badName;
    if (files.some((f) => f.path.toLowerCase() === name.toLowerCase() && f.path !== except)) return fmt(t.nameTaken, { name });
    return null;
  };
  const createError = creating !== null && creating.trim() ? problem(creating.trim()) : null;
  const renameError = renaming && renaming.value.trim() ? problem(renaming.value.trim(), renaming.from) : null;

  const submitCreate = (e: FormEvent) => {
    e.preventDefault();
    const name = creating?.trim() ?? "";
    if (!name || problem(name)) return;
    onCreate(name);
    setCreating(null);
  };
  const submitRename = (e: FormEvent) => {
    e.preventDefault();
    if (!renaming) return;
    const name = renaming.value.trim();
    if (name && name !== renaming.from && !problem(name, renaming.from)) onRename(renaming.from, name);
    if (!name || name === renaming.from || !problem(name, renaming.from)) setRenaming(null);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 shrink-0 items-center gap-1 px-3">
        <h2 className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">{t.explorer}</h2>
        <button type="button" onClick={() => setCreating("")} aria-label={t.newFile} title={t.newFile} className="flex h-6 w-6 items-center justify-center rounded text-stone-500 hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer">
          <FilePlus2 className="h-4 w-4" />
        </button>
      </div>
      <p className="truncate px-3 pb-1 font-khmer text-xs font-semibold text-stone-700 dark:text-stone-300">{title}</p>
      <ul className="min-h-0 flex-1 overflow-y-auto pb-2 scrollbar-thin" aria-label={t.explorer}>
        {files.map((f) => (
          <li key={f.path}>
            {renaming?.from === f.path ? (
              <form onSubmit={submitRename} className="px-2 py-0.5">
                <input
                  autoFocus
                  value={renaming.value}
                  onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                  onBlur={submitRename}
                  onKeyDown={(e) => e.key === "Escape" && setRenaming(null)}
                  aria-label={t.rename}
                  aria-invalid={!!renameError}
                  className="w-full rounded border border-gold bg-surface px-2 py-0.5 font-mono text-[13px] text-stone-900 focus:outline-none dark:text-stone-100"
                />
                {renameError && <p role="alert" className="mt-1 font-khmer text-[11px] leading-snug text-rose-700 dark:text-rose-300">{renameError}</p>}
              </form>
            ) : (
              <div
                className={cn(
                  "group flex items-center gap-2 px-3 py-1 text-[13px]",
                  f.path === active ? "bg-gold/15 text-stone-900 dark:text-stone-100" : "text-stone-700 hover:bg-raised dark:text-stone-300",
                )}
              >
                <button type="button" onClick={() => onOpen(f.path)} onDoubleClick={() => setRenaming({ from: f.path, value: f.path })} className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer">
                  <FileBadge path={f.path} />
                  <span className="truncate font-mono">{f.path}</span>
                </button>
                <button type="button" onClick={() => setRenaming({ from: f.path, value: f.path })} aria-label={`${t.rename}: ${f.path}`} title={t.rename} className="hidden h-5 w-5 shrink-0 items-center justify-center rounded text-stone-500 hover:text-stone-900 group-hover:flex group-focus-within:flex dark:hover:text-stone-100 cursor-pointer">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                {files.length > 1 && (
                  <button
                    type="button"
                    onClick={() => (confirm === f.path ? (onDelete(f.path), setConfirm(null)) : setConfirm(f.path))}
                    onBlur={() => setConfirm((c) => (c === f.path ? null : c))}
                    aria-label={confirm === f.path ? t.confirmDelete : fmt(t.deleteFile, { name: f.path })}
                    title={confirm === f.path ? t.confirmDelete : fmt(t.deleteFile, { name: f.path })}
                    className={cn(
                      "h-5 shrink-0 items-center justify-center rounded cursor-pointer",
                      confirm === f.path ? "flex gap-1 bg-rose-600 px-1.5 text-[10px] font-semibold text-white" : "hidden w-5 text-stone-500 hover:text-rose-600 group-hover:flex group-focus-within:flex",
                    )}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {confirm === f.path && <span className="font-khmer">{t.confirmDelete}</span>}
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
        {creating !== null && (
          <li>
            <form onSubmit={submitCreate} className="px-2 py-1">
              <input
                autoFocus
                value={creating}
                onChange={(e) => setCreating(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setCreating(null)}
                onBlur={() => !creating.trim() && setCreating(null)}
                placeholder={t.newFilePlaceholder}
                aria-label={t.newFile}
                aria-invalid={!!createError}
                className="w-full rounded border border-gold bg-surface px-2 py-0.5 font-mono text-[13px] text-stone-900 placeholder:text-stone-400 focus:outline-none dark:text-stone-100"
              />
              {createError && <p role="alert" className="mt-1 font-khmer text-[11px] leading-snug text-rose-700 dark:text-rose-300">{createError}</p>}
            </form>
          </li>
        )}
      </ul>
    </div>
  );
}

/* ───────── Bottom panel ───────── */

export interface Line {
  kind: OutputKind;
  text: string;
}

const LINE_STYLE: Record<OutputKind, string> = {
  out: "text-stone-800 dark:text-stone-200",
  err: "text-rose-700 dark:text-rose-300",
  info: "text-stone-500 dark:text-stone-400",
  in: "text-amber-700 dark:text-gold-light",
};

function Lines({ lines }: { lines: Line[] }) {
  return (
    <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-5">
      {lines.map((l, i) => <span key={i} className={LINE_STYLE[l.kind]}>{l.text}</span>)}
    </pre>
  );
}

export type BottomTab = "output" | "input" | "preview";

export function BottomPanel({ t, tab, onTab, lines, running, result, stdin, onStdin, preview, previewKey, frameRef, big, onBig, onClear, onAskAi }: {
  t: T;
  tab: BottomTab;
  onTab(tab: BottomTab): void;
  lines: Line[];
  running: "loading" | "running" | null;
  result: RunResult | null;
  stdin: string;
  onStdin(value: string): void;
  preview: string | null;
  previewKey: number;
  frameRef: RefObject<HTMLIFrameElement | null>;
  big: boolean;
  onBig(): void;
  onClear(): void;
  onAskAi(): void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, result]);
  const failed = !!result && !result.ok && !result.stopped;
  const tabs: [BottomTab, string][] = [["output", t.output], ["input", t.input], ...(preview ? [["preview", t.preview] as [BottomTab, string]] : [])];
  const summary = result && (
    <p className={cn("mt-2 flex items-center gap-1.5 font-khmer text-xs", failed ? "text-rose-700 dark:text-rose-300" : "text-stone-500 dark:text-stone-400")}>
      {result.ok ? <CircleCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> : result.stopped ? <Square className="h-3 w-3" aria-hidden="true" /> : <CircleX className="h-3.5 w-3.5" aria-hidden="true" />}
      {result.timedOut ? fmt(t.timedOut, { s: Math.round(result.ms / 1000) }) : result.stopped ? t.stopped : result.ok ? fmt(t.finished, { s: (result.ms / 1000).toFixed(2) }) : t.failed}
    </p>
  );
  return (
    <section className="flex h-full min-h-0 flex-col border-t border-line bg-surface" aria-label={t.output}>
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-line px-2" role="tablist">
        {tabs.map(([id, name]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => onTab(id)}
            className={cn(
              "h-full border-b-2 px-2.5 font-khmer text-[11px] font-semibold uppercase tracking-wide cursor-pointer",
              tab === id ? "border-gold text-stone-900 dark:text-stone-100" : "border-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200",
            )}
          >
            {name}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-1">
          {failed && (
            <button type="button" onClick={onAskAi} className="inline-flex items-center gap-1.5 rounded-md bg-gold/15 px-2 py-1 font-khmer text-[11px] font-semibold text-amber-800 hover:bg-gold/25 dark:text-gold cursor-pointer">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {t.askAboutError}
            </button>
          )}
          <button type="button" onClick={onClear} aria-label={t.clearOutput} title={t.clearOutput} className="flex h-7 w-7 items-center justify-center rounded text-stone-500 hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={onBig} aria-label={big ? t.shrinkPanel : t.expandPanel} title={big ? t.shrinkPanel : t.expandPanel} className="flex h-7 w-7 items-center justify-center rounded text-stone-500 hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer">
            {big ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
      {tab === "output" && (
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 py-3 scrollbar-thin" role="log" aria-live="polite">
          {running && (
            <p className="mb-2 flex items-center gap-2 font-khmer text-xs text-stone-500 dark:text-stone-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-gold" aria-hidden="true" />
              {running === "loading" ? t.loadingPython : t.running}
            </p>
          )}
          {lines.length > 0 ? <Lines lines={lines} /> : !running && !result && <p className="font-khmer text-xs text-stone-500">{t.noOutput}</p>}
          {summary}
          {result?.error?.includes("EOFError") && <p className="mt-1 font-khmer text-xs text-amber-800 dark:text-gold-light">{t.needsInput}</p>}
        </div>
      )}
      {tab === "input" && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 px-4 py-3">
          <label htmlFor="codelab-stdin" className="font-khmer text-xs text-stone-500 dark:text-stone-400">{t.inputHelp}</label>
          <textarea
            id="codelab-stdin"
            value={stdin}
            onChange={(e) => onStdin(e.target.value)}
            spellCheck={false}
            className="min-h-0 flex-1 resize-none rounded-lg border border-line bg-basalt p-2 font-mono text-[13px] text-stone-900 focus:border-gold focus:outline-none dark:text-stone-100"
          />
        </div>
      )}
      {tab === "preview" && preview && (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* No allow-same-origin: the page can't reach the app, its storage or the learner's sign-in. */}
          <iframe key={previewKey} ref={frameRef} title={t.preview} sandbox="allow-scripts" srcDoc={preview} className="min-h-0 w-full flex-1 bg-white" />
          {lines.length > 0 && (
            <div ref={scroller} className="max-h-28 shrink-0 overflow-y-auto border-t border-line px-4 py-2 scrollbar-thin" role="log">
              <Lines lines={lines} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* ───────── Exercise ───────── */

export function ExercisePanel({ t, exercise, checks, checking, onCheck }: {
  t: T;
  exercise: Exercise;
  checks: CheckResult[] | null;
  checking: boolean;
  onCheck(): void;
}) {
  const [hint, setHint] = useState(false);
  const [solution, setSolution] = useState(false);
  const passed = checks?.filter((c) => c.ok).length ?? 0;
  const all = !!checks && checks.length > 0 && passed === checks.length;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 scrollbar-thin">
        <h3 className="font-khmer text-base font-bold text-stone-900 dark:text-[#F5F3EA]">{exercise.title}</h3>
        <div className="lesson-content text-sm"><MarkdownContent content={exercise.task} /></div>
        {checks && (
          <div className={cn("rounded-xl border p-3", all ? "border-emerald-500/40 bg-emerald-500/10" : "border-line bg-basalt")} role="status">
            <p className={cn("mb-2 font-khmer text-sm font-semibold", all ? "text-emerald-700 dark:text-emerald-300" : "text-stone-800 dark:text-stone-200")}>
              {all ? fmt(t.allPassed, { n: checks.length }) : fmt(t.somePassed, { passed, total: checks.length })}
            </p>
            <ul className="space-y-1.5">
              {checks.map((c, i) => (
                <li key={i} className="flex items-start gap-2 text-xs">
                  {c.ok ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-label="✓" /> : <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" aria-label="✗" />}
                  <span className={cn("min-w-0 break-words", c.ok ? "font-mono text-stone-500 dark:text-stone-400" : "text-rose-700 dark:text-rose-300")}>
                    {c.ok ? c.check || c.message : c.message}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {exercise.hint && (hint ? (
          <p className="flex gap-2 rounded-xl border border-gold/40 bg-gold/10 p-3 font-khmer text-sm text-stone-800 dark:text-stone-200">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-gold" aria-hidden="true" />
            {exercise.hint}
          </p>
        ) : (
          <button type="button" onClick={() => setHint(true)} className="inline-flex items-center gap-1.5 font-khmer text-xs font-semibold text-amber-800 hover:underline dark:text-gold cursor-pointer">
            <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
            {t.showHint}
          </button>
        ))}
        <div>
          <button type="button" onClick={() => setSolution((v) => !v)} aria-expanded={solution} className="font-khmer text-xs text-stone-500 hover:underline dark:text-stone-400 cursor-pointer">
            {solution ? t.hideSolution : t.showSolution}
          </button>
          {solution && <div className="mt-2"><MarkdownContent content={"```" + exercise.language + "\n" + exercise.solution + "\n```"} /></div>}
        </div>
      </div>
      <div className="shrink-0 border-t border-line p-3">
        <button type="button" onClick={onCheck} disabled={checking} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gold px-4 py-2.5 font-khmer text-sm font-semibold text-stone-950 hover:brightness-110 disabled:opacity-60 cursor-pointer">
          {checking ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <CircleCheck className="h-4 w-4" aria-hidden="true" />}
          {checking ? t.checking : t.checkAnswer}
        </button>
      </div>
    </div>
  );
}

/* ───────── Sastra AI ───────── */

export interface AiTurn {
  q: string;
  a: string;
  status: "streaming" | "done" | "error";
}

export function AiPanel({ t, turns, busy, canExplain, onAsk, onStop }: {
  t: T;
  turns: AiTurn[];
  busy: boolean;
  canExplain: boolean;
  onAsk(question: string): void;
  onStop(): void;
}) {
  const [text, setText] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns]);
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!text.trim() || busy) return;
    onAsk(text.trim());
    setText("");
  };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={scroller} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 scrollbar-thin" aria-live="polite">
        {turns.length === 0 && <p className="font-khmer text-sm leading-relaxed text-stone-600 dark:text-stone-400">{t.aiIntro}</p>}
        {turns.map((x, i) => (
          <div key={i} className="space-y-2">
            <div className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-tr-sm bg-gold/15 px-3 py-2 font-khmer text-sm text-stone-900 dark:text-stone-100">{x.q || t.explainError}</div>
            <div className="rounded-2xl rounded-tl-sm border border-line bg-surface px-3 py-2">
              <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-gold"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> {t.ai}</p>
              {x.a ? <MarkdownContent content={x.a} /> : x.status === "streaming" ? (
                <p className="flex items-center gap-2 font-khmer text-sm text-stone-500"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> {t.thinking}</p>
              ) : null}
              {x.status === "error" && !x.a && <p className="font-khmer text-sm text-rose-700 dark:text-rose-300">{t.aiFailed}</p>}
            </div>
          </div>
        ))}
      </div>
      <div className="shrink-0 space-y-2 border-t border-line p-3">
        {canExplain && !busy && (
          <button type="button" onClick={() => onAsk("")} className="rounded-full border border-line px-2.5 py-1 font-khmer text-[11px] text-stone-700 hover:border-gold/60 hover:text-amber-800 dark:text-stone-300 dark:hover:text-gold cursor-pointer">
            {t.explainError}
          </button>
        )}
        <form onSubmit={submit} className="flex items-end gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder={t.aiPlaceholder}
            aria-label={t.aiPlaceholder}
            className="max-h-32 min-h-[40px] flex-1 resize-none rounded-xl border border-line bg-surface px-3 py-2 font-khmer text-sm text-stone-900 placeholder:text-stone-400 focus:border-gold/60 focus:outline-none dark:text-stone-100"
          />
          {busy ? (
            <button type="button" onClick={onStop} aria-label={t.stop} title={t.stop} className="flex h-10 w-10 items-center justify-center rounded-xl border border-line-strong text-stone-700 hover:bg-raised dark:text-stone-200 cursor-pointer">
              <Square className="h-4 w-4" />
            </button>
          ) : (
            <button type="submit" disabled={!text.trim()} aria-label={t.send} title={t.send} className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold text-black hover:brightness-110 disabled:opacity-40 cursor-pointer">
              <Send className="h-4 w-4" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

/* ───────── My projects ───────── */

export function ProjectsMenu({ t, current }: { t: T; current: string }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const { data: projects, isFetching } = useListProjectsQuery(undefined, { skip: !open });
  const [remove] = useDeleteProjectMutation();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const others = (projects ?? []).filter((p) => p.id !== current);
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 font-khmer text-xs font-medium text-stone-700 hover:bg-raised dark:text-stone-300 cursor-pointer"
      >
        <span className="hidden sm:inline">{t.projects}</span>
        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="sr-only sm:hidden">{t.projects}</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-1 w-72 overflow-hidden rounded-xl border border-line bg-surface shadow-xl">
          <p className="border-b border-line px-3 py-2 font-khmer text-xs font-semibold text-stone-600 dark:text-stone-400">{t.projects}</p>
          <ul className="max-h-80 overflow-y-auto py-1 scrollbar-thin">
            {isFetching && !projects && <li className="flex justify-center py-4"><Loader2 className="h-4 w-4 animate-spin text-gold" /></li>}
            {projects && others.length === 0 && <li className="px-3 py-3 font-khmer text-xs text-stone-500">{t.noProjects}</li>}
            {others.map((p) => (
              <li key={p.id} className="group flex items-center gap-1 px-1">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    navigate({ name: "learn", code: p.id });
                  }}
                  className="min-w-0 flex-1 rounded-lg px-2 py-1.5 text-left hover:bg-raised cursor-pointer"
                >
                  <span className="block truncate font-khmer text-sm text-stone-900 dark:text-stone-100">{p.title}</span>
                  <span className="block font-mono text-[11px] text-stone-500">{new Date(p.updated_at * 1000).toLocaleDateString()}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (confirm !== p.id) return setConfirm(p.id);
                    setConfirm(null);
                    await remove(p.id);
                  }}
                  aria-label={confirm === p.id ? t.confirmDelete : fmt(t.deleteProject, { name: p.title })}
                  title={confirm === p.id ? t.confirmDelete : fmt(t.deleteProject, { name: p.title })}
                  className={cn(
                    "flex h-7 shrink-0 items-center justify-center rounded-md cursor-pointer",
                    confirm === p.id ? "gap-1 bg-rose-600 px-2 text-[10px] font-semibold text-white" : "w-7 text-stone-400 hover:text-rose-600",
                  )}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {confirm === p.id && <span className="font-khmer">{t.confirmDelete}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** A panel's header with a title and a close button. */
export function PanelHeader({ t, title, icon, onClose }: { t: T; title: string; icon: ReactNode; onClose(): void }) {
  return (
    <div className="flex h-9 shrink-0 items-center gap-2 border-b border-line px-3">
      {icon}
      <h2 className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-300">{title}</h2>
      <button type="button" onClick={onClose} aria-label={t.closePanel} title={t.closePanel} className="flex h-6 w-6 items-center justify-center rounded text-stone-500 hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
