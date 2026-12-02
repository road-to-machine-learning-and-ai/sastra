/**
 * The Code Lab (#/learn/code/<project>): an editor laid out like VS Code (Explorer, tabs, Monaco,
 * a bottom panel with Output, Input and Preview, a status bar) with the lesson's exercise and
 * Sastra AI beside it. Code runs in the learner's browser; the project is saved to their account.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { ArrowLeft, CodeXml, Files, Loader2, Play, Sparkles, Square, Target, X } from "lucide-react";
import { cn } from "../../lib/utils";
import { fmt, navigate } from "../../lib/route";
import { useTranslation } from "../../i18n/useTranslation";
import { API_BASE, authHeaders } from "../../config/api";
import type { RootState } from "../../store";
import type { LessonLanguage } from "../learning/learningApi";
import { apiError, streamHelp, useGetProjectQuery, useUpdateProjectMutation, type CodeFile, type CodeProject } from "./codeLabApi";
import { buildPreview, editorLanguage, extension, languageName, openFileFor, PREVIEW_MESSAGE, rememberOpenFile, runTarget } from "./files";
import { runCode, type RunHandle, type RunResult } from "./runners";
import type { CheckResult, OutputKind } from "./protocol";
import MonacoEditor from "./MonacoEditor";
import { AiPanel, BottomPanel, Explorer, ExercisePanel, FileBadge, PanelHeader, ProjectsMenu, type AiTurn, type BottomTab, type Line, type T } from "./CodeLabPanels";

const SAVE_AFTER_MS = 800;
const MAX_OUTPUT_CHARS = 200_000;
const lessonLanguage = (locale: string): LessonLanguage => (["km", "en", "fr", "zh"].includes(locale) ? (locale as LessonLanguage) : "en");

export default function CodeLab({ projectId }: { projectId: string }) {
  const { t: all } = useTranslation();
  const t = all.codeLab;
  const { data: project, isLoading, isError } = useGetProjectQuery(projectId);
  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center gap-2 font-khmer text-sm text-stone-500" role="status">
        <Loader2 className="h-5 w-5 animate-spin text-gold" /> {t.opening}
      </div>
    );
  }
  if (isError || !project) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="font-khmer text-sm text-rose-700 dark:text-rose-300">{t.notFound}</p>
        <button type="button" onClick={() => navigate({ name: "learn" })} className="rounded-lg border border-line-strong px-3 py-1.5 font-khmer text-xs hover:border-gold/60 cursor-pointer">{t.backToLearning}</button>
      </div>
    );
  }
  // A fresh editor for each project: its state starts from what the server kept.
  return <Workbench key={project.id} t={t} project={project} />;
}

const outputText = (lines: Line[]) => lines.map((l) => l.text).join("");

function Workbench({ t, project }: { t: T; project: CodeProject }) {
  const { locale } = useTranslation();
  const language = lessonLanguage(locale);
  const dark = useSelector((s: RootState) => s.theme.current === "dark");
  const [updateProject] = useUpdateProjectMutation();
  const exercise = project.exercise;

  // ── Files, tabs and saving ──
  const [files, setFiles] = useState<CodeFile[]>(project.files);
  const [title, setTitle] = useState(project.title);
  const first = useMemo(() => {
    const wanted = openFileFor(project.id);
    return project.files.find((f) => f.path === wanted)?.path ?? project.files[0]?.path ?? null;
  }, [project]);
  const [tabs, setTabs] = useState<string[]>(first ? [first] : []);
  const [active, setActive] = useState<string | null>(first);
  const [save, setSave] = useState<"saved" | "dirty" | "saving" | "error">("saved");
  const [saveError, setSaveError] = useState("");
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const version = useRef(0);
  const savedVersion = useRef(0);
  const latest = useRef({ files, title });
  latest.current = { files, title };
  const chain = useRef<Promise<void>>(Promise.resolve());

  const saveNow = useCallback(() => {
    chain.current = chain.current.then(async () => {
      const v = version.current;
      if (v === savedVersion.current) return;
      setSave("saving");
      try {
        await updateProject({ id: project.id, ...latest.current }).unwrap();
        savedVersion.current = Math.max(savedVersion.current, v);
        setSave(version.current === v ? "saved" : "dirty");
      } catch (e) {
        setSaveError(apiError(e) ?? "");
        setSave("error");
      }
    });
    return chain.current;
  }, [project.id, updateProject]);

  useEffect(() => {
    if (save !== "dirty") return;
    const timer = setTimeout(() => void saveNow(), SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [save, files, title, saveNow]);

  // Leaving with changes not saved yet: save them on the way out.
  useEffect(() => {
    const unload = () => {
      if (version.current === savedVersion.current) return;
      void fetch(`${API_BASE}/api/code/projects/${project.id}`, {
        method: "PUT",
        keepalive: true,
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(latest.current),
      }).catch(() => undefined);
    };
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("beforeunload", unload);
      if (version.current !== savedVersion.current) void saveNow();
    };
  }, [project.id, saveNow]);

  const changed = () => {
    version.current += 1;
    setSave("dirty");
  };
  const editFiles = (next: (files: CodeFile[]) => CodeFile[]) => {
    setFiles(next);
    changed();
  };
  const open = (path: string) => {
    setTabs((ts) => (ts.includes(path) ? ts : [...ts, path]));
    setActive(path);
    rememberOpenFile(project.id, path);
  };
  const closeTab = (path: string) => {
    const i = tabs.indexOf(path);
    const next = tabs.filter((p) => p !== path);
    setTabs(next);
    if (active === path) setActive(next[Math.min(i, next.length - 1)] ?? null);
  };

  // ── Panels ──
  const wide = typeof window === "undefined" || window.innerWidth >= 768;
  const [explorer, setExplorer] = useState(wide);
  const [side, setSide] = useState<"exercise" | "ai" | null>(exercise && wide ? "exercise" : null);
  const [bottomTab, setBottomTab] = useState<BottomTab>("output");
  const [bigPanel, setBigPanel] = useState(false);

  // ── Running ──
  const [running, setRunning] = useState<"loading" | "running" | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [result, setResult] = useState<RunResult | null>(null);
  const [checks, setChecks] = useState<CheckResult[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [stdin, setStdin] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState(0);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const handle = useRef<RunHandle | null>(null);

  const append = useCallback((kind: OutputKind, text: string) => {
    setLines((prev) => {
      const last = prev[prev.length - 1];
      const next = last && last.kind === kind ? [...prev.slice(0, -1), { kind, text: last.text + text }] : [...prev, { kind, text }];
      let size = next.reduce((n, l) => n + l.text.length, 0);
      while (size > MAX_OUTPUT_CHARS && next.length > 1) size -= next.shift()!.text.length;
      return next;
    });
  }, []);

  // The preview's console output (only from our own preview frame).
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { kind?: string; text?: unknown } | null;
      if (!frameRef.current || e.source !== frameRef.current.contentWindow || !data || !(PREVIEW_MESSAGE in data)) return;
      append(data.kind === "err" ? "err" : "out", String(data.text ?? ""));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [append]);

  const run = useCallback(async (mode: "run" | "check" = "run") => {
    if (handle.current) return;
    const { files: current } = latest.current;
    let target: { runner: "python" | "javascript" | "web"; entry: string } | null;
    if (mode === "check" && exercise) {
      const ext = exercise.language === "python" ? ".py" : ".js";
      const entry = current.find((f) => f.path === `main${ext}`) ?? current.find((f) => extension(f.path) === ext);
      target = { runner: exercise.language, entry: entry?.path ?? `main${ext}` };
    } else target = active ? runTarget(current, active) : null;
    setResult(null);
    if (!target) {
      setLines([{ kind: "info", text: `${fmt(t.cantRun, { name: active ?? "" })}\n` }]);
      setBottomTab("output");
      return;
    }
    setLines([]);
    if (target.runner === "web") {
      setPreview(buildPreview(current, target.entry));
      setPreviewKey((k) => k + 1);
      setBottomTab("preview");
      return;
    }
    setBottomTab("output");
    if (mode === "check") {
      setChecks(null);
      setChecking(true);
    }
    setRunning("running");
    const h = runCode(target.runner, { files: current, entry: target.entry, stdin, tests: mode === "check" ? exercise?.tests : undefined }, {
      output: append,
      status: setRunning,
    });
    handle.current = h;
    const res = await h.done;
    handle.current = null;
    setRunning(null);
    setResult(res);
    if (mode === "check") {
      setChecking(false);
      setChecks(res.checks ?? (res.error ? [{ ok: false, message: res.error }] : []));
      setSide("exercise");
    }
  }, [active, append, exercise, stdin, t.cantRun]);

  const stop = () => handle.current?.stop();

  // Ctrl/Cmd+Enter runs and Ctrl/Cmd+S saves, wherever the focus is (Monaco handles its own).
  const runRef = useRef(run);
  runRef.current = run;
  const onRun = useCallback(() => void runRef.current(), []);
  const onSave = useCallback(() => void saveNow(), [saveNow]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === "Enter") {
        e.preventDefault();
        onRun();
      } else if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        onSave();
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [onRun, onSave]);

  // ── Sastra AI ──
  const [turns, setTurns] = useState<AiTurn[]>([]);
  const asking = useRef<AbortController | null>(null);
  const ask = async (question: string) => {
    if (asking.current) return;
    setSide("ai");
    const history = turns
      .filter((x) => x.status === "done" && x.a)
      .slice(-6)
      .flatMap((x) => [{ role: "user" as const, content: x.q || t.explainError }, { role: "assistant" as const, content: x.a }]);
    setTurns((prev) => [...prev, { q: question, a: "", status: "streaming" }]);
    const setLast = (patch: Partial<AiTurn>) => setTurns((prev) => [...prev.slice(0, -1), { ...prev[prev.length - 1], ...patch }]);
    const ctrl = new AbortController();
    asking.current = ctrl;
    let text = "";
    try {
      const r = await streamHelp(
        { files: latest.current.files, active: active ?? "", output: outputText(lines).slice(-8000), question, history, project: project.id, language },
        (chunk) => {
          text += chunk;
          setLast({ a: text });
        },
        ctrl.signal,
      );
      setLast({ status: r.error ? "error" : "done" });
    } catch {
      setLast({ status: ctrl.signal.aborted ? "done" : "error" });
    } finally {
      asking.current = null;
    }
  };

  const back = () => navigate(project.major && project.topic ? { name: "learn", major: project.major, topic: project.topic } : { name: "learn" });
  const activeFile = files.find((f) => f.path === active) ?? null;
  const target = active ? runTarget(files, active) : null;
  const failed = !!result && !result.ok && !result.stopped;

  const saveLabel = save === "saved" ? t.saved : save === "saving" ? t.saving : save === "error" ? `${t.saveFailed}${saveError ? `: ${saveError}` : ""}` : t.unsaved;

  return (
    <div className="flex h-full min-h-0 flex-col bg-basalt">
      {/* Title bar */}
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-panel px-2 sm:px-3">
        <button type="button" onClick={back} aria-label={project.topic ? t.backToLesson : t.backToLearning} title={project.topic ? t.backToLesson : t.backToLearning} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-700 hover:bg-raised hover:text-amber-700 dark:text-stone-300 dark:hover:text-gold cursor-pointer">
          <ArrowLeft className="h-4 w-4" />
        </button>
        <CodeXml className="hidden h-5 w-5 shrink-0 text-amber-700 dark:text-gold sm:block" aria-hidden="true" />
        <div className="flex min-w-0 flex-1 items-baseline gap-2">
          <input
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              changed();
            }}
            maxLength={200}
            aria-label={t.projectTitle}
            className="min-w-0 max-w-md flex-1 truncate rounded-md border border-transparent bg-transparent px-1.5 py-1 font-khmer text-sm font-semibold text-stone-900 hover:border-line focus:border-gold focus:outline-none dark:text-stone-100"
          />
          <button
            type="button"
            onClick={() => void saveNow()}
            className={cn("hidden shrink-0 font-khmer text-[11px] sm:inline cursor-pointer", save === "error" ? "text-rose-700 dark:text-rose-300" : "text-stone-500")}
            role="status"
          >
            {saveLabel}
          </button>
        </div>
        <ProjectsMenu t={t} current={project.id} />
        {running ? (
          <button type="button" onClick={stop} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-rose-500/50 px-3 font-khmer text-xs font-semibold text-rose-700 hover:bg-rose-500/10 dark:text-rose-300 cursor-pointer">
            <Square className="h-3.5 w-3.5 fill-current" /> {t.stop}
          </button>
        ) : (
          <button type="button" onClick={onRun} title={t.runShortcut} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-gold px-3 font-khmer text-xs font-semibold text-stone-950 hover:brightness-110 cursor-pointer">
            <Play className="h-3.5 w-3.5 fill-current" /> {t.run}
          </button>
        )}
      </header>

      <div className="relative flex min-h-0 flex-1">
        {/* Activity bar */}
        <nav className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-line bg-panel py-2" aria-label={t.title}>
          {([
            ["explorer", Files, t.explorer, explorer, () => setExplorer((v) => !v)],
            ...(exercise ? [["exercise", Target, t.exercise, side === "exercise", () => setSide((s) => (s === "exercise" ? null : "exercise"))] as const] : []),
            ["ai", Sparkles, t.ai, side === "ai", () => setSide((s) => (s === "ai" ? null : "ai"))],
          ] as const).map(([id, Icon, name, on, toggle]) => (
            <button
              key={id}
              type="button"
              onClick={toggle}
              aria-pressed={on}
              aria-label={name}
              title={name}
              className={cn(
                "relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors cursor-pointer",
                on ? "text-stone-900 dark:text-stone-100" : "text-stone-500 hover:text-stone-900 dark:hover:text-stone-100",
              )}
            >
              {on && <span className="absolute -left-1 top-2 bottom-2 w-0.5 rounded-full bg-gold" aria-hidden="true" />}
              <Icon className="h-5 w-5" />
            </button>
          ))}
        </nav>

        {explorer && (
          <aside className="absolute inset-y-0 left-12 z-30 w-60 border-r border-line bg-panel shadow-xl md:static md:z-auto md:shadow-none">
            <Explorer
              t={t}
              title={title}
              files={files}
              active={active}
              onOpen={(path) => {
                open(path);
                if (!wide) setExplorer(false);
              }}
              onCreate={(path) => {
                editFiles((fs) => [...fs, { path, content: "" }]);
                open(path);
              }}
              onRename={(from, to) => {
                editFiles((fs) => fs.map((f) => (f.path === from ? { ...f, path: to } : f)));
                setTabs((ts) => ts.map((p) => (p === from ? to : p)));
                if (active === from) setActive(to);
              }}
              onDelete={(path) => {
                editFiles((fs) => fs.filter((f) => f.path !== path));
                closeTab(path);
              }}
            />
          </aside>
        )}

        <main className="flex min-w-0 flex-1 flex-col">
          {/* Tabs */}
          <div className="flex h-9 shrink-0 items-stretch overflow-x-auto border-b border-line bg-panel [scrollbar-width:none]" role="tablist">
            {tabs.map((path) => (
              <div
                key={path}
                className={cn(
                  "group flex shrink-0 items-center gap-1.5 border-r border-line pl-3 pr-1 text-[13px]",
                  path === active ? "border-t-2 border-t-gold bg-basalt text-stone-900 dark:text-stone-100" : "border-t-2 border-t-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200",
                )}
              >
                <button type="button" role="tab" aria-selected={path === active} onClick={() => open(path)} className="flex items-center gap-1.5 font-mono cursor-pointer">
                  <FileBadge path={path} />
                  {path}
                </button>
                <button type="button" onClick={() => closeTab(path)} aria-label={fmt(t.closeTab, { name: path })} title={fmt(t.closeTab, { name: path })} className="flex h-5 w-5 items-center justify-center rounded text-stone-400 opacity-60 hover:bg-raised hover:text-stone-800 hover:opacity-100 dark:hover:text-stone-200 cursor-pointer">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <div className="relative min-h-0 flex-1">
              {activeFile ? (
                <MonacoEditor
                  path={`${project.id}/${activeFile.path}`}
                  value={activeFile.content}
                  language={editorLanguage(activeFile.path)}
                  dark={dark}
                  label={activeFile.path}
                  onChange={(content) => editFiles((fs) => fs.map((f) => (f.path === activeFile.path ? { ...f, content } : f)))}
                  onCursor={(line, col) => setCursor({ line, col })}
                  onRun={onRun}
                  onSave={onSave}
                />
              ) : (
                <p className="flex h-full items-center justify-center font-khmer text-sm text-stone-500">{t.noFileOpen}</p>
              )}
            </div>
            <div className={cn("shrink-0", bigPanel ? "h-[62%]" : "h-[34%] min-h-[150px]")}>
              <BottomPanel
                t={t}
                tab={bottomTab}
                onTab={setBottomTab}
                lines={lines}
                running={running}
                result={result}
                stdin={stdin}
                onStdin={setStdin}
                preview={preview}
                previewKey={previewKey}
                frameRef={frameRef}
                big={bigPanel}
                onBig={() => setBigPanel((v) => !v)}
                onClear={() => {
                  setLines([]);
                  setResult(null);
                }}
                onAskAi={() => void ask("")}
              />
            </div>
          </div>
        </main>

        {side && (
          <aside className="absolute inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col border-l border-line bg-panel shadow-xl lg:static lg:z-auto lg:w-[380px] lg:max-w-none lg:shadow-none" aria-label={side === "exercise" ? t.exercise : t.ai}>
            {side === "exercise" && exercise ? (
              <>
                <PanelHeader t={t} title={t.exercise} icon={<Target className="h-4 w-4 text-amber-700 dark:text-gold" aria-hidden="true" />} onClose={() => setSide(null)} />
                <ExercisePanel t={t} exercise={exercise} checks={checks} checking={checking} onCheck={() => void run("check")} />
              </>
            ) : (
              <>
                <PanelHeader t={t} title={t.ai} icon={<Sparkles className="h-4 w-4 text-amber-700 dark:text-gold" aria-hidden="true" />} onClose={() => setSide(null)} />
                <AiPanel t={t} turns={turns} busy={turns[turns.length - 1]?.status === "streaming"} canExplain={failed} onAsk={(q) => void ask(q)} onStop={() => asking.current?.abort()} />
              </>
            )}
          </aside>
        )}
      </div>

      {/* Status bar */}
      <footer className="flex h-6 shrink-0 items-center gap-4 border-t border-line bg-panel px-3 font-khmer text-[11px] text-stone-600 dark:text-stone-400">
        <span className={cn("flex items-center gap-1.5", running && "text-amber-700 dark:text-gold")}>
          {running ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />}
          {target ? `${target.runner === "python" ? "Python 3" : target.runner === "javascript" ? "JavaScript" : "HTML"} · ${t.inBrowser}` : t.inBrowser}
        </span>
        <span className="ml-auto hidden sm:inline">{fmt(t.lnCol, { line: cursor.line, col: cursor.col })}</span>
        {activeFile && <span>{languageName(activeFile.path)}</span>}
      </footer>
    </div>
  );
}
