/**
 * Learning (#/learn): cards for each major; a major (#/learn/<id>) opens its roadmap as a mind
 * map, and a topic opens its lesson beside the map, with follow-up questions.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { ArrowLeft, GraduationCap, Loader2 } from "lucide-react";
import { cn } from "../../lib/utils";
import { fmt, navigate } from "../../lib/route";
import { useTranslation } from "../../i18n/useTranslation";
import { SidebarToggle } from "../../components/SidebarToggle";
import { useGetMajorQuery, type LessonLanguage, type RoadmapNode } from "./learningApi";
import { branchIds, label, lessonsUnder, nextLesson, pathTo } from "./roadmap";
import { recordVisit, useProgress } from "./progress";
import { MindMap } from "./MindMap";
import { LessonPanel } from "./LessonPanel";
import { MajorsHome } from "./MajorsHome";

// The Code Lab carries the editor (Monaco), so it loads only when a project is opened.
const CodeLab = lazy(() => import("../codelab/CodeLab"));

const lessonLanguage = (locale: string): LessonLanguage => (["km", "en", "fr", "zh"].includes(locale) ? (locale as LessonLanguage) : "en");

export default function LearningView({ major, topic, code }: { major?: string; topic?: string; code?: string }) {
  if (code) {
    return (
      <Suspense fallback={<div className="flex h-full items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-gold" /></div>}>
        <CodeLab projectId={code} />
      </Suspense>
    );
  }
  return major ? <Roadmap major={major} topic={topic} /> : <MajorsHome />;
}

/**
 * The page's title row: no background, border or shadow. `floating` lays it over the map, so the
 * canvas runs up to the top of the page and only the header's own buttons catch clicks.
 */
function PageHeader({ title, subtitle, back, floating }: { title: string; subtitle?: string; back?: { label: string; onClick: () => void }; floating?: boolean }) {
  return (
    <header
      className={cn(
        "flex shrink-0 items-center gap-2 border-0 bg-transparent px-3 py-2.5 shadow-none sm:px-5",
        floating && "pointer-events-none absolute inset-x-0 top-0 z-30 [&>*]:pointer-events-auto",
      )}
    >
      <SidebarToggle />
      {back && (
        <button type="button" onClick={back.onClick} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-stone-700 hover:bg-raised hover:text-amber-700 dark:text-stone-300 dark:hover:text-gold cursor-pointer" aria-label={back.label} title={back.label}>
          <ArrowLeft className="h-4 w-4" />
        </button>
      )}
      <GraduationCap className="h-5 w-5 shrink-0 text-amber-700 dark:text-gold" aria-hidden="true" />
      <div className="min-w-0">
        <h1 className="truncate font-khmer text-base font-semibold text-stone-900 dark:text-[#F5F3EA]">{title}</h1>
        {subtitle && <p className="truncate font-khmer text-xs text-stone-600 dark:text-stone-400">{subtitle}</p>}
      </div>
    </header>
  );
}

/** A topic in the URL (#/learn/<major>/<topic>) opens its lesson; every topic opened is remembered for "Continue learning". */
function Roadmap({ major, topic: linkedTopic }: { major: string; topic?: string }) {
  const { t: all, locale } = useTranslation();
  const t = all.learning;
  const language = lessonLanguage(locale);
  const { data, isLoading, isError } = useGetMajorQuery({ id: major, language });
  const { done, toggle } = useProgress(major);
  const [open, setOpen] = useState<Set<string> | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const [panelWidth, setPanelWidth] = useState<number | null>(readPanelWidth);

  const tree = data?.tree;
  // At first, the major and its areas (like NotebookLM's first view).
  const openSet = useMemo(() => open ?? new Set(tree ? [tree.id] : []), [open, tree]);
  const total = useMemo(() => (tree ? lessonsUnder(tree).length : 0), [tree]);
  const doneCount = useMemo(() => (tree ? lessonsUnder(tree).filter((l) => done.has(l.id)).length : 0), [tree, done]);
  const path = useMemo(() => (tree && selectedId ? pathTo(tree, selectedId) : []), [tree, selectedId]);

  const onToggle = useCallback((id: string) => {
    setOpen((prev) => {
      const next = new Set(prev ?? (tree ? [tree.id] : []));
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, [tree]);

  const select = useCallback((node: RoadmapNode) => {
    if (!tree) return;
    // Show where the topic is: open every branch on its way.
    setOpen((prev) => {
      const next = new Set(prev ?? [tree.id]);
      for (const n of pathTo(tree, node.id).slice(0, -1)) next.add(n.id);
      return next;
    });
    setSelectedId(node.id);
    recordVisit(major, node.id);
  }, [tree, major]);

  const linked = useRef<string | null>(null);
  useEffect(() => {
    if (!tree || !linkedTopic || linked.current === linkedTopic) return;
    linked.current = linkedTopic;
    const found = pathTo(tree, linkedTopic);
    if (found.length > 1) select(found[found.length - 1]);
  }, [tree, linkedTopic, select]);

  if (isLoading) {
    return (
      <div className="flex h-full flex-col">
        <PageHeader title={t.title} back={{ label: t.allMajors, onClick: () => navigate({ name: "learn" }) }} />
        <div className="flex flex-1 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-gold" /></div>
      </div>
    );
  }
  if (isError || !data || !tree) {
    return (
      <div className="flex h-full flex-col">
        <PageHeader title={t.title} back={{ label: t.allMajors, onClick: () => navigate({ name: "learn" }) }} />
        <p className="p-8 text-center font-khmer text-sm text-rose-700 dark:text-rose-300">{t.loadFailed}</p>
      </div>
    );
  }

  const topic = path[path.length - 1];
  return (
    <div className="relative h-full min-h-0">
      {/* The map's dotted canvas fills the page; the header and the lesson card float on it. */}
      <div ref={rowRef} className="absolute inset-0 flex bg-[radial-gradient(circle,rgba(120,113,108,0.18)_1px,transparent_1px)] [background-size:22px_22px]">
        <div className="min-w-0 flex-1">
          <MindMap
            tree={tree}
            locale={locale}
            open={openSet}
            selectedId={selectedId}
            done={done}
            t={t}
            onToggle={onToggle}
            onSelect={select}
            onExpandAll={() => setOpen(new Set(branchIds(tree)))}
            onCollapseAll={() => setOpen(new Set([tree.id]))}
          />
        </div>
        {topic && (
          <div
            className="absolute inset-x-2 bottom-2 top-16 z-20 lg:relative lg:inset-auto lg:w-[var(--lesson-w,min(560px,48%))] lg:min-w-[360px] lg:max-w-[calc(100%-320px)] lg:shrink-0 lg:py-3 lg:pr-3"
            style={panelWidth ? ({ "--lesson-w": `${panelWidth}px` } as CSSProperties) : undefined}
          >
            <ResizeHandle rowRef={rowRef} width={panelWidth} label={t.resizePanel} onChange={setPanelWidth} onCommit={savePanelWidth} />
            <LessonPanel
              key={`${topic.id}|${language}`}
              t={t}
              major={major}
              practice={data.major.practice === "code"}
              path={path}
              language={language}
              locale={locale}
              done={done.has(topic.id)}
              onToggleDone={() => toggle(topic.id)}
              next={nextLesson(tree, topic.id)}
              onNext={select}
              onClose={() => setSelectedId(null)}
            />
          </div>
        )}
      </div>
      <PageHeader
        floating
        title={label(tree, locale)}
        subtitle={fmt(t.progress, { done: doneCount, total })}
        back={{ label: t.allMajors, onClick: () => navigate({ name: "learn" }) }}
      />
    </div>
  );
}

const PANEL_WIDTH_KEY = "sastra_learning_panel_width";
const PANEL_MIN = 360;
/** The map keeps at least this much room beside the lesson card. */
const MAP_MIN = 320;
const KEY_STEP = 32;

function readPanelWidth(): number | null {
  try {
    const w = Number(localStorage.getItem(PANEL_WIDTH_KEY));
    return Number.isFinite(w) && w >= PANEL_MIN ? w : null;
  } catch {
    return null;
  }
}

function savePanelWidth(width: number | null) {
  try {
    if (width) localStorage.setItem(PANEL_WIDTH_KEY, String(width));
    else localStorage.removeItem(PANEL_WIDTH_KEY);
  } catch {
    /* storage unavailable: the width lasts for this visit */
  }
}

/**
 * The lesson card's left edge (wide screens): drag it, or focus it and use ← →, to make the card
 * wider or narrower; a double-click goes back to the usual width. The width is kept in this browser.
 */
function ResizeHandle({ rowRef, width, label, onChange, onCommit }: {
  rowRef: RefObject<HTMLDivElement | null>;
  width: number | null;
  label: string;
  onChange: (width: number | null) => void;
  onCommit: (width: number | null) => void;
}) {
  const drag = useRef<{ right: number; room: number } | null>(null);
  const latest = useRef(width);
  const clamp = (w: number, rowWidth: number) => Math.round(Math.max(PANEL_MIN, Math.min(rowWidth - MAP_MIN, w)));
  const set = (w: number | null) => {
    latest.current = w;
    onChange(w);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const row = rowRef.current?.getBoundingClientRect();
    if (!row || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { right: row.right, room: row.width };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d) set(clamp(d.right - e.clientX, d.room));
  };
  const onPointerUp = () => {
    if (!drag.current) return;
    drag.current = null;
    onCommit(latest.current);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const row = rowRef.current?.getBoundingClientRect();
    const current = width ?? e.currentTarget.parentElement?.getBoundingClientRect().width ?? 560;
    if (!row) return;
    const next = clamp(current + (e.key === "ArrowLeft" ? KEY_STEP : -KEY_STEP), row.width);
    set(next);
    onCommit(next);
  };
  const reset = () => {
    set(null);
    onCommit(null);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width ?? undefined}
      aria-valuemin={PANEL_MIN}
      tabIndex={0}
      title={label}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      onDoubleClick={reset}
      className="group absolute bottom-3 left-0 top-3 z-10 hidden w-3 -translate-x-1/2 cursor-col-resize touch-none items-center justify-center focus-visible:outline-none lg:flex"
    >
      <span className="h-12 w-1 rounded-full bg-stone-400/50 transition-colors group-hover:bg-gold group-focus-visible:bg-gold group-active:bg-gold dark:bg-stone-500/50" />
    </div>
  );
}

