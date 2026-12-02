/**
 * A topic's lesson, written by the AI (once, then kept by the server), and follow-up questions
 * answered from it. Lessons and answers stream in as they are written.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, BookOpen, CheckCircle2, Circle, CodeXml, Loader2, RotateCcw, Send, Square, X } from "lucide-react";
import { cn } from "../../lib/utils";
import { MarkdownContent } from "../../components/chat/MarkdownContent";
import type { TranslationSchema } from "../../i18n/translations";
import { streamLearning, type LessonLanguage, type RoadmapNode } from "./learningApi";
import { isLesson, label } from "./roadmap";
import { useTranslation } from "../../i18n/useTranslation";
import { fileForSnippet } from "../codelab/files";
import { useLessonCodeLab } from "../codelab/useLessonCodeLab";

type T = TranslationSchema["learning"];

interface QA {
  q: string;
  a: string;
  status: "streaming" | "done" | "error";
}

const SLOW_AFTER_MS = 8000;

/* Kept for the visit, so going back to a topic doesn't ask again. */
const lessons = new Map<string, string>();
const threads = new Map<string, QA[]>();

export function LessonPanel({ t, major, practice = false, path, language, locale, done, onToggleDone, next, onNext, onClose }: {
  t: T;
  major: string;
  /** The major's lessons can be practised in the Code Lab. */
  practice?: boolean;
  /** From the root to the topic. */
  path: RoadmapNode[];
  language: LessonLanguage;
  locale: string;
  done: boolean;
  onToggleDone: () => void;
  next: RoadmapNode | null;
  onNext: (node: RoadmapNode) => void;
  onClose: () => void;
}) {
  const topic = path[path.length - 1];
  const key = `${major}|${topic.id}|${language}`;
  const codeT = useTranslation().t.codeLab;
  const lab = useLessonCodeLab({ major, topic: topic.id, title: label(topic, locale), language });
  const [lesson, setLesson] = useState(() => lessons.get(key) ?? "");
  const [status, setStatus] = useState<"loading" | "streaming" | "done" | "error">(() => (lessons.has(key) ? "done" : "loading"));
  const [qas, setQas] = useState<QA[]>(() => threads.get(key) ?? []);
  const [question, setQuestion] = useState("");
  const [attempt, setAttempt] = useState(0);
  const asking = useRef<AbortController | null>(null);
  const body = useRef<HTMLDivElement>(null);

  // The lesson: from this visit's memory, else from the server (which writes it once).
  useEffect(() => {
    if (lessons.has(key)) return;
    const ctrl = new AbortController();
    let text = "";
    setLesson("");
    setStatus("loading");
    streamLearning("lesson", { major, topic: topic.id, language }, (chunk) => {
      text += chunk;
      setLesson(text);
      setStatus("streaming");
    }, ctrl.signal)
      .then((res) => {
        if (ctrl.signal.aborted) return;
        if (res.error || !text.trim()) {
          setStatus("error");
          return;
        }
        lessons.set(key, text);
        setStatus("done");
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setStatus("error");
      });
    return () => ctrl.abort();
    // The lesson depends only on the topic (key) and retries (attempt).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  useEffect(() => () => asking.current?.abort(), []);

  // A lesson nobody has opened yet is written now, which can take a while: say so.
  const [slowAttempt, setSlowAttempt] = useState<number | null>(null);
  useEffect(() => {
    if (status !== "loading") return;
    const timer = setTimeout(() => setSlowAttempt(attempt), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [status, attempt]);
  const slow = status === "loading" && slowAttempt === attempt;

  const saveThread = useCallback((list: QA[]) => {
    threads.set(key, list);
    setQas(list);
  }, [key]);

  const ask = async (q: string) => {
    const text = q.trim();
    if (!text || qas.some((x) => x.status === "streaming")) return;
    setQuestion("");
    const history = qas.filter((x) => x.status === "done").slice(-6).flatMap((x) => [
      { role: "user" as const, content: x.q.slice(0, 6000) },
      { role: "assistant" as const, content: x.a.slice(0, 6000) },
    ]);
    let list = [...qas, { q: text, a: "", status: "streaming" as const }];
    saveThread(list);
    const ctrl = new AbortController();
    asking.current = ctrl;
    let answer = "";
    const update = (patch: Partial<QA>) => {
      list = list.map((x, i) => (i === list.length - 1 ? { ...x, ...patch } : x));
      saveThread(list);
    };
    requestAnimationFrame(() => body.current?.scrollTo?.({ top: body.current.scrollHeight, behavior: "smooth" }));
    try {
      const res = await streamLearning("ask", { major, topic: topic.id, language, question: text, history }, (chunk) => {
        answer += chunk;
        update({ a: answer });
      }, ctrl.signal);
      update({ status: res.error && !answer ? "error" : "done", a: answer || res.error || "" });
    } catch {
      update({ status: answer ? "done" : "error" });
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(question);
  };
  const busy = qas.some((x) => x.status === "streaming");
  const quick = [t.askSimpler, t.askExample, t.askQuiz, t.askRealWorld];

  return (
    <aside
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-[4px] border border-line bg-panel shadow-[0_10px_32px_rgba(0,0,0,0.12)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.55)]"
      aria-label={label(topic, locale)}
    >
      <header className="shrink-0 border-b border-line px-4 py-3 sm:px-5">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate font-khmer text-[11px] text-stone-500 dark:text-stone-400">
              {path.slice(0, -1).map((n) => label(n, locale)).join(" › ")}
            </p>
            <h2 className="mt-0.5 font-khmer text-lg font-semibold leading-snug text-stone-900 dark:text-[#F5F3EA]">
              {!isLesson(topic) && <span className="mr-2 rounded-md bg-gold/15 px-1.5 py-0.5 align-middle text-[11px] font-medium text-amber-800 dark:text-gold">{t.overview}</span>}
              {label(topic, locale)}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-600 hover:bg-raised dark:text-stone-400 cursor-pointer" aria-label={t.closeLesson} title={t.closeLesson}>
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {isLesson(topic) && (
            <button
              type="button"
              onClick={onToggleDone}
              aria-pressed={done}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-khmer text-xs font-medium transition-colors cursor-pointer",
                done ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-line-strong text-stone-700 hover:border-gold/60 dark:text-stone-200",
              )}
            >
              {done ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
              {done ? t.doneLabel : t.markDone}
            </button>
          )}
          {practice && isLesson(topic) && <PracticeButton lab={lab} t={codeT} />}
          {next && (
            <button type="button" onClick={() => onNext(next)} className="inline-flex min-w-0 items-center gap-1.5 rounded-lg bg-gold px-2.5 py-1.5 font-khmer text-xs font-semibold text-black hover:brightness-110 cursor-pointer">
              <span className="shrink-0">{t.nextTopic}:</span>
              <span className="truncate">{label(next, locale)}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          )}
        </div>
      </header>

      <div ref={body} className="min-h-0 flex-1 overflow-y-auto px-4 py-4 scrollbar-thin sm:px-5">
        {status === "loading" && (
          <div className="space-y-2 py-8 font-khmer text-sm text-stone-600 dark:text-stone-400" role="status">
            <p className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin text-gold" /> {t.lessonLoading}</p>
            {slow && <p className="max-w-sm pl-6 text-xs leading-relaxed text-stone-500">{t.lessonSlow}</p>}
          </div>
        )}
        {status === "error" && !lesson && (
          <div className="space-y-3 py-6 text-center" role="alert">
            <p className="font-khmer text-sm text-rose-700 dark:text-rose-300">{t.lessonFailed}</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 font-khmer text-xs hover:border-gold/60 cursor-pointer">
              <RotateCcw className="h-3.5 w-3.5" /> {t.retry}
            </button>
          </div>
        )}
        {lesson && (
          <article className="lesson-content" aria-busy={status === "streaming"}>
            <MarkdownContent
              content={lesson}
              codeAction={(code, lang) => (status === "done" && fileForSnippet(lang) ? <OpenExample code={code} language={lang} lab={lab} label={codeT.openInLab} failed={codeT.openFailed} /> : null)}
            />
          </article>
        )}

        {qas.length > 0 && (
          <section className="mt-6 space-y-4 border-t border-line pt-4" aria-live="polite">
            {qas.map((x, i) => (
              <div key={i} className="space-y-2">
                <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-sm bg-gold/15 px-3 py-2 font-khmer text-sm text-stone-900 dark:text-stone-100">
                  <span className="sr-only">{t.you}: </span>{x.q}
                </div>
                <div className="rounded-2xl rounded-tl-sm border border-line bg-surface px-3 py-2">
                  <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-gold"><BookOpen className="h-3.5 w-3.5" /> {t.tutor}</p>
                  {x.a ? <MarkdownContent content={x.a} /> : x.status === "streaming" ? (
                    <p className="flex items-center gap-2 font-khmer text-sm text-stone-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> {t.thinking}</p>
                  ) : null}
                  {x.status === "error" && !x.a && <p className="font-khmer text-sm text-rose-700 dark:text-rose-300">{t.lessonFailed}</p>}
                </div>
              </div>
            ))}
          </section>
        )}
      </div>

      <footer className="shrink-0 border-t border-line px-3 py-3 sm:px-4">
        {status === "done" && (
          <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {quick.map((q) => (
              <button key={q} type="button" disabled={busy} onClick={() => void ask(q)} className="shrink-0 whitespace-nowrap rounded-full border border-line px-2.5 py-1 font-khmer text-[11px] text-stone-700 hover:border-gold/60 hover:text-amber-800 disabled:opacity-50 dark:text-stone-300 dark:hover:text-gold cursor-pointer">
                {q}
              </button>
            ))}
          </div>
        )}
        <form onSubmit={submit} className="flex items-end gap-2">
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void ask(question);
              }
            }}
            rows={1}
            maxLength={2000}
            disabled={status !== "done"}
            placeholder={t.askPlaceholder}
            aria-label={t.askPlaceholder}
            className="max-h-32 min-h-[40px] flex-1 resize-none rounded-xl border border-line bg-surface px-3 py-2 font-khmer text-sm text-stone-900 placeholder:text-stone-400 focus:border-gold/60 focus:outline-none disabled:opacity-50 dark:text-stone-100"
          />
          {busy ? (
            <button type="button" onClick={() => asking.current?.abort()} className="flex h-10 w-10 items-center justify-center rounded-xl border border-line-strong text-stone-700 hover:bg-raised dark:text-stone-200 cursor-pointer" aria-label={t.stop} title={t.stop}>
              <Square className="h-4 w-4" />
            </button>
          ) : (
            <button type="submit" disabled={!question.trim() || status !== "done"} className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold text-black hover:brightness-110 disabled:opacity-40 cursor-pointer" aria-label={t.send} title={t.send}>
              <Send className="h-4 w-4" />
            </button>
          )}
        </form>
      </footer>
    </aside>
  );
}

type Lab = ReturnType<typeof useLessonCodeLab>;

/** "Open in Code Lab" on a lesson's code example. */
function OpenExample({ code, language, lab, label: text, failed }: { code: string; language: string; lab: Lab; label: string; failed: string }) {
  const [state, setState] = useState<"idle" | "opening" | "error">("idle");
  const open = async () => {
    setState("opening");
    try {
      await lab.openExample(language, code);
    } catch {
      setState("error");
    }
  };
  return (
    <button
      type="button"
      onClick={() => void open()}
      disabled={state === "opening"}
      title={state === "error" ? failed : text}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-60",
        state === "error" ? "text-rose-300" : "bg-[#D4AF37]/15 text-[#F5D061] hover:bg-[#D4AF37]/25",
      )}
    >
      {state === "opening" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CodeXml className="h-3.5 w-3.5" />}
      <span className="font-khmer">{state === "error" ? failed : text}</span>
    </button>
  );
}

/** Practise the lesson in the Code Lab: a small exercise with checks, written the first time it's asked for. */
function PracticeButton({ lab, t }: { lab: Lab; t: TranslationSchema["codeLab"] }) {
  const [state, setState] = useState<"idle" | "loading" | "none" | "error">("idle");
  const go = async () => {
    setState("loading");
    try {
      setState((await lab.openPractice()) === "none" ? "none" : "idle");
    } catch {
      setState("error");
    }
  };
  if (state === "none") {
    return <span className="inline-flex items-center rounded-lg px-2.5 py-1.5 font-khmer text-xs text-stone-500">{t.practiceNone}</span>;
  }
  return (
    <button
      type="button"
      onClick={() => void go()}
      disabled={state === "loading"}
      title={state === "error" ? t.practiceFailed : undefined}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-khmer text-xs font-medium transition-colors cursor-pointer disabled:opacity-70",
        state === "error" ? "border-rose-500/50 text-rose-700 dark:text-rose-300" : "border-gold/60 text-amber-800 hover:bg-gold/10 dark:text-gold",
      )}
    >
      {state === "loading" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CodeXml className="h-4 w-4" />}
      {state === "loading" ? t.practiceLoading : state === "error" ? t.practiceFailed : t.practice}
    </button>
  );
}
