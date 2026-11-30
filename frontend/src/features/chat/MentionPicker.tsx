import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ComponentType, type KeyboardEvent, type Ref } from "react";
import { AtSign, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, FileImage, FileText, GraduationCap, Layers, Loader2, Newspaper } from "lucide-react";
import { useTranslation } from "../../i18n/useTranslation";
import { cn } from "../../lib/utils";
import { fmt } from "../../lib/route";
import type { MessageRef } from "../../types/chat";
import { useListAllFilesQuery, useListFoldersQuery } from "../workspace/workspaceApi";
import type { WorkspaceFile } from "../workspace/types";
import { useLatestNewsQuery, type NewsStory } from "../news/newsApi";
import { useListTopicsQuery, type LessonLanguage, type Major, type TopicEntry } from "../learning/learningApi";
import { isLesson, label } from "../learning/roadmap";

export interface MentionPickerHandle {
  /** Keys typed in the chat box while the menu is open; true when the menu used the key. */
  onKey: (e: KeyboardEvent) => boolean;
}

interface MentionPickerProps {
  /** What was typed after "@": filters the open list (or, on the first page, searches everything). */
  query: string;
  onPick: (ref: MessageRef) => void;
  /** The query should be emptied (after opening or leaving a list). */
  onResetQuery: () => void;
  onClose: () => void;
  ref?: Ref<MentionPickerHandle>;
}

type Level = { kind: "root" } | { kind: "docs" } | { kind: "news" } | { kind: "learn" } | { kind: "major"; id: string; name: string };

interface Row {
  key: string;
  icon: ComponentType<{ className?: string }>;
  title: string;
  subtitle?: string;
  badge?: string;
  /** A lesson that's already written (it opens at once in Learning). */
  ready?: boolean;
  disabled?: boolean;
  /** Opens a list rather than picking. */
  opens?: boolean;
  /** Heading above this row (search results are grouped by where they come from). */
  group?: string;
  choose: () => void;
}

const PER_GROUP = 5;
const MAX_ROWS = 60;
const LANGS: LessonLanguage[] = ["km", "en", "fr", "zh"];

const has = (q: string, ...texts: (string | undefined)[]) => texts.some((text) => text?.toLowerCase().includes(q));

function shortDate(iso: string, locale: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return d.toLocaleDateString(locale === "km" ? "km-KH" : locale, { day: "numeric", month: "short" });
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

/** Marks the first row of a group with the group's heading. */
const grouped = (group: string, rows: Row[]) => rows.map((r, i) => (i === 0 ? { ...r, group } : r));

/**
 * The chat box's "@" menu: Documents, News and Learning, then the items of each, to attach to the
 * next message. Typing after "@" on the first page searches all three.
 */
export default function MentionPicker({ query, onPick, onResetQuery, onClose, ref }: MentionPickerProps) {
  const { t: all, locale } = useTranslation();
  const t = all.input;
  const language: LessonLanguage = LANGS.includes(locale as LessonLanguage) ? (locale as LessonLanguage) : "en";
  const [level, setLevel] = useState<Level>({ kind: "root" });
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const q = query.trim().toLowerCase();
  const searching = level.kind === "root" && !!q;

  // Each list loads when it's first needed (and stays cached).
  const wantDocs = level.kind === "docs" || searching;
  const wantNews = level.kind === "news" || searching;
  const wantTopics = level.kind === "learn" || level.kind === "major" || searching;
  const files = useListAllFilesQuery(undefined, { skip: !wantDocs });
  const folders = useListFoldersQuery(undefined, { skip: !wantDocs });
  const news = useLatestNewsQuery(undefined, { skip: !wantNews });
  const topics = useListTopicsQuery(language, { skip: !wantTopics });

  const folderNames = useMemo(() => new Map((folders.data ?? []).map((f) => [f.id, f.name])), [folders.data]);
  const docs = useMemo(() => [...(files.data ?? [])].sort((a, b) => b.updated_at - a.updated_at), [files.data]);
  const stories = useMemo(() => [...(news.data ?? [])].sort((a, b) => b.published_at.localeCompare(a.published_at)), [news.data]);
  const majors = useMemo(() => {
    const seen = new Map<string, Major>();
    for (const e of topics.data ?? []) if (!seen.has(e.major.id)) seen.set(e.major.id, e.major);
    return [...seen.values()];
  }, [topics.data]);

  const enter = (next: Level) => {
    setLevel(next);
    onResetQuery();
  };
  const back = () => {
    setLevel(level.kind === "major" ? { kind: "learn" } : { kind: "root" });
    onResetQuery();
  };

  const docRow = (f: WorkspaceFile): Row => ({
    key: `doc:${f.id}`,
    icon: f.mime_type.startsWith("image/") ? FileImage : FileText,
    title: f.name,
    subtitle:
      f.status === "processing" ? t.docsNotReady
      : f.status === "failed" ? t.docsFailed
      : [folderNames.get(f.folder_id), fmt(all.files.wordsCount, { n: f.word_count })].filter(Boolean).join(" · "),
    disabled: f.status !== "ready",
    choose: () => onPick({ kind: "doc", id: f.id, name: f.name }),
  });
  const newsRow = (s: NewsStory): Row => ({
    key: `news:${s.id}`,
    icon: Newspaper,
    title: s.title,
    subtitle: [s.source, shortDate(s.published_at, locale)].filter(Boolean).join(" · "),
    choose: () => onPick({ kind: "news", id: s.id, name: s.title }),
  });
  const topicRow = (e: TopicEntry, withMajor: boolean): Row => {
    const name = label(e.node, locale);
    return {
      key: `lesson:${e.major.id}/${e.node.id}`,
      icon: isLesson(e.node) ? BookOpen : Layers,
      title: name,
      subtitle: e.path.slice(withMajor ? 0 : 1, -1).map((n) => label(n, locale)).join(" › "),
      badge: isLesson(e.node) ? undefined : all.learning.overview,
      ready: e.ready,
      choose: () => onPick({ kind: "lesson", id: `${e.major.id}/${e.node.id}`, name }),
    };
  };
  const topicMatches = (e: TopicEntry) => has(q, e.node.en, e.node.km);

  let rows: Row[] = [];
  if (level.kind === "root" && !q) {
    rows = [
      { key: "docs", icon: FileText, title: t.mentionDocuments, subtitle: t.mentionDocumentsHint, opens: true, choose: () => enter({ kind: "docs" }) },
      { key: "news", icon: Newspaper, title: t.mentionNews, subtitle: t.mentionNewsHint, opens: true, choose: () => enter({ kind: "news" }) },
      { key: "learn", icon: GraduationCap, title: t.mentionLearning, subtitle: t.mentionLearningHint, opens: true, choose: () => enter({ kind: "learn" }) },
    ];
  } else if (searching) {
    rows = [
      ...grouped(t.mentionDocuments, docs.filter((f) => has(q, f.name)).slice(0, PER_GROUP).map(docRow)),
      ...grouped(t.mentionNews, stories.filter((s) => has(q, s.title, s.source)).slice(0, PER_GROUP).map(newsRow)),
      ...grouped(t.mentionLearning, (topics.data ?? []).filter(topicMatches).slice(0, PER_GROUP).map((e) => topicRow(e, true))),
    ];
  } else if (level.kind === "docs") {
    rows = docs.filter((f) => has(q, f.name)).slice(0, MAX_ROWS).map(docRow);
  } else if (level.kind === "news") {
    rows = stories.filter((s) => has(q, s.title, s.source)).slice(0, MAX_ROWS).map(newsRow);
  } else if (level.kind === "learn") {
    rows = q
      ? (topics.data ?? []).filter(topicMatches).slice(0, MAX_ROWS).map((e) => topicRow(e, true))
      : majors.map((m) => ({
          key: `major:${m.id}`,
          icon: GraduationCap,
          title: locale === "km" ? m.km : m.en,
          subtitle: fmt(all.learning.lessonsCount, { n: m.lessons }),
          opens: true,
          choose: () => enter({ kind: "major", id: m.id, name: locale === "km" ? m.km : m.en }),
        }));
  } else if (level.kind === "major") {
    const mine = (topics.data ?? []).filter((e) => e.major.id === level.id && (!q || topicMatches(e)));
    rows = (q ? mine.slice(0, MAX_ROWS) : mine).map((e) => topicRow(e, false));
  }

  const loading =
    (level.kind === "docs" && files.isLoading) ||
    (level.kind === "news" && news.isLoading) ||
    ((level.kind === "learn" || level.kind === "major") && topics.isLoading) ||
    (searching && !rows.length && (files.isLoading || news.isLoading || topics.isLoading));
  const failed =
    (level.kind === "docs" && files.isError) ||
    (level.kind === "news" && news.isError) ||
    ((level.kind === "learn" || level.kind === "major") && topics.isError);
  const empty =
    level.kind === "docs" && !q && files.isSuccess && !docs.length ? t.mentionNoDocs
    : level.kind === "news" && !q && news.isSuccess && !stories.length ? t.mentionNoNews
    : null;

  // A new list starts at its first row.
  const listKey = `${level.kind}:${level.kind === "major" ? level.id : ""}|${q}`;
  const [shownKey, setShownKey] = useState(listKey);
  if (shownKey !== listKey) {
    setShownKey(listKey);
    setActive(0);
  }

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [active]);

  const choose = (i: number) => {
    const row = rows[i];
    if (row && !row.disabled) row.choose();
  };

  useImperativeHandle(ref, () => ({
    onKey(e) {
      const count = rows.length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (count) setActive((a) => (a + (e.key === "ArrowDown" ? 1 : count - 1)) % count);
        return true;
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        choose(active);
        return true;
      }
      if (e.key === "ArrowRight" && rows[active]?.opens) {
        e.preventDefault();
        choose(active);
        return true;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        if (level.kind === "root") onClose();
        else back();
        return true;
      }
      // Backspace (or ←) on an empty query goes back a level instead of deleting the "@".
      if ((e.key === "Backspace" || e.key === "ArrowLeft") && level.kind !== "root" && !query) {
        e.preventDefault();
        back();
        return true;
      }
      return false;
    },
  }));

  const title =
    level.kind === "docs" ? t.mentionDocuments
    : level.kind === "news" ? t.mentionNews
    : level.kind === "learn" ? t.mentionLearning
    : level.kind === "major" ? level.name
    : t.mentionTitle;

  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label={title}
      className="absolute bottom-full left-0 right-0 z-40 mb-3 max-h-80 overflow-y-auto rounded-2xl border border-gold/50 bg-surface/98 p-2 shadow-2xl shadow-black/20 dark:shadow-black/90 backdrop-blur-2xl scrollbar-thin animate-fade-in"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line px-2.5 pb-1.5 pt-1 text-[11px] text-stone-600 dark:text-stone-400">
        {level.kind === "root" ? (
          <span className="flex items-center gap-1.5 font-khmer font-semibold text-amber-700 dark:text-gold">
            <AtSign className="h-3.5 w-3.5" />
            {title}
          </span>
        ) : (
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={back} className="flex min-w-0 items-center gap-1 font-semibold text-amber-700 dark:text-gold hover:opacity-80 cursor-pointer" title={t.docsBack}>
            <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-khmer">{title}</span>
          </button>
        )}
        <span className="hidden shrink-0 font-mono text-[10px] text-stone-500 sm:inline">{t.shortcutsHelp}</span>
      </div>

      <div className="mt-1 space-y-0.5">
        {loading && (
          <div className="flex items-center gap-2 px-3 py-3 text-xs text-stone-600 dark:text-stone-400" role="status">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
        )}
        {!loading && failed && <p className="px-3 py-3 font-khmer text-[13px] text-rose-700 dark:text-rose-300">{t.mentionLoadFailed}</p>}
        {!loading && !failed && empty && <p className="px-3 py-3 font-khmer text-[13px] text-stone-600 dark:text-stone-400">{empty}</p>}
        {!loading && !failed && q && !rows.length && (
          <p className="px-3 py-3 font-khmer text-[13px] text-stone-600 dark:text-stone-400">{fmt(t.docsNoMatch, { q: query.trim() })}</p>
        )}

        {rows.map((r, i) => {
          const Icon = r.icon;
          return (
            <div key={r.key}>
              {r.group && <p className="px-3 pb-1 pt-2 font-khmer text-[11px] font-semibold text-stone-500" role="presentation">{r.group}</p>}
              <button
                type="button"
                role="option"
                aria-selected={i === active}
                aria-disabled={r.disabled || undefined}
                data-index={i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(i)}
                onMouseEnter={() => setActive(i)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors",
                  i === active ? "border-gold/50 bg-gold/15 text-amber-800 dark:text-gold" : "border-transparent text-stone-700 dark:text-stone-300 hover:bg-raised",
                  r.disabled ? "cursor-default opacity-60" : "cursor-pointer",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-khmer text-[13.5px] font-medium">{r.title}</span>
                  {r.subtitle && <span className="block truncate font-khmer text-[11px] text-stone-500">{r.subtitle}</span>}
                </span>
                {r.ready && (
                  <span title={t.mentionLessonReady} className="shrink-0 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-label={t.mentionLessonReady} />
                  </span>
                )}
                {r.badge && <span className="shrink-0 rounded-md bg-gold/15 px-1.5 py-0.5 font-khmer text-[10px] font-medium text-amber-800 dark:text-gold">{r.badge}</span>}
                {r.opens && <ChevronRight className="h-4 w-4 shrink-0 text-stone-500" />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
