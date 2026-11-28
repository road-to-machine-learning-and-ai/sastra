import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Loader2,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { API_BASE, authHeaders } from "../../config/api";
import { MarkdownContent } from "../../components/chat/MarkdownContent";
import { navigate } from "../../lib/route";
import { cn } from "../../lib/utils";
import type { RootState } from "../../store";
import { setPanelOpen } from "../agent/agentSlice";

/* ────────────────────────── Types ────────────────────────── */

type Story = {
  title: string;
  url: string;
  source: string;
  published_at: string;
  region: "Cambodia" | "World";
  sector?: string;
};
type Briefing = { fetched_at: string; stories: Story[] };

/* ──────────────────────── Constants ──────────────────────── */

const IMAGES = [
  "/images/cards/card-angkor.webp",
  "/images/cards/card-economy.webp",
  "/images/cards/card-tech.webp",
  "/images/cards/card-language.webp",
  "/images/cards/card-history.webp",
];
const PAGE_SIZE = 9;

const CATEGORY_LABELS: Record<string, string> = {
  general: "General",
  politics: "Politics",
  business: "Business",
  startups: "Startups",
  technology: "Technology",
  agriculture: "Agriculture",
  sports: "Sports",
  health: "Health",
  education: "Education",
  environment: "Environment",
  culture: "Culture",
  world: "World",
  region: "Region",
  government: "Government",
};

const CATEGORY_COLORS: Record<string, string> = {
  general: "bg-stone-500/15 text-stone-300 border-stone-500/30",
  politics: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  business: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  startups: "bg-yellow-500/15 text-yellow-300 border-yellow-500/30",
  technology: "bg-teal-500/15 text-teal-300 border-teal-500/30",
  agriculture: "bg-lime-500/15 text-lime-300 border-lime-500/30",
  sports: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  health: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  education: "bg-yellow-600/15 text-yellow-300 border-yellow-600/30",
  environment: "bg-teal-600/15 text-teal-300 border-teal-600/30",
  culture: "bg-amber-600/15 text-amber-300 border-amber-600/30",
  world: "bg-stone-400/15 text-stone-300 border-stone-400/30",
  region: "bg-yellow-700/15 text-yellow-300 border-yellow-700/30",
  government: "bg-red-500/15 text-red-300 border-red-500/30",
};

/* ──────────────────────── Helpers ────────────────────────── */

const SECTOR_IMAGE_OFFSET: Record<string, number> = {
  general: 0,
  business: 1,
  economy: 1,
  startups: 1,
  technology: 2,
  culture: 3,
  education: 3,
  language: 3,
  politics: 4,
  government: 4,
  history: 4,
  agriculture: 0,
  environment: 2,
  health: 1,
  sports: 4,
  world: 2,
  region: 0,
};

function imageFor(story: Story, index: number): string {
  const sector = (story.sector || "").toLowerCase().trim();
  const offset = SECTOR_IMAGE_OFFSET[sector] ?? 0;
  return IMAGES[(offset + index) % IMAGES.length];
}

function cleanHeadline(title: string, source: string): string {
  const trimmed = title.trim();
  const suffix = ` - ${source.trim()}`;
  if (source.trim() && trimmed.endsWith(suffix)) {
    return trimmed.slice(0, -suffix.length).trim();
  }
  return trimmed;
}

function readingTime(story: Story): number {
  // Backend doesn't provide body text; estimate from title length as a heuristic.
  const words = story.title.split(/\s+/).length;
  return Math.max(2, Math.ceil(words / 3));
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function formatRelative(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(iso);
}

function dateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* ═══════════════════════ Category Badge ═══════════════════════ */

function CategoryBadge({ sector, region }: { sector?: string; region: string }) {
  const key = (sector || "general").toLowerCase();
  const color = CATEGORY_COLORS[key] || CATEGORY_COLORS.general;
  const label = CATEGORY_LABELS[key] || sector || region;
  return (
    <span className={cn("inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide backdrop-blur-sm", color)}>
      {label}
    </span>
  );
}

/* ═══════════════════════ News Card ═══════════════════════ */

interface NewsCardProps {
  story: Story;
  index: number;
  saved: boolean;
  onBookmark: (url: string) => void;
  onRead: (story: Story) => void;
  onAttach: (story: Story) => void;
}

function NewsCard({ story, index, saved, onBookmark, onRead, onAttach }: NewsCardProps) {
  return (
    <article
      onClick={() => onRead(story)}
      onKeyDown={(e) => { if (e.key === "Enter") onRead(story); }}
      role="button"
      tabIndex={0}
      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-line bg-surface/80 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-gold/40 hover:shadow-lg hover:shadow-gold/5 focus-visible:ring-2 focus-visible:ring-gold"
    >
      {/* Thumbnail — consistent 16:9 aspect ratio */}
      <div className="relative aspect-[16/9] shrink-0 overflow-hidden bg-raised">
        <img
          src={imageFor(story, index)}
          alt=""
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
        <div className="absolute left-3 top-3">
          <CategoryBadge sector={story.sector} region={story.region} />
        </div>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onBookmark(story.url); }}
          aria-label={saved ? "Remove bookmark" : "Bookmark story"}
          className={cn(
            "absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg backdrop-blur-md transition-all",
            saved
              ? "bg-gold/90 text-black"
              : "bg-black/50 text-white hover:bg-black/70",
          )}
        >
          <Bookmark className="h-3.5 w-3.5" fill={saved ? "currentColor" : "none"} />
        </button>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground transition-colors group-hover:text-amber-700 dark:group-hover:text-gold">
          {cleanHeadline(story.title, story.source)}
        </h3>

        {/* Meta */}
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground/70">{story.source}</span>
          <span className="text-line-strong">·</span>
          <span>{formatRelative(story.published_at)}</span>
          <span className="text-line-strong">·</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {readingTime(story)} min
          </span>
        </div>

        {/* Actions */}
        <div className="mt-auto flex items-center gap-2 pt-3">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onRead(story); }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-raised/50 px-3 py-1.5 text-xs font-medium text-foreground transition-all hover:border-gold/50 hover:bg-gold/10 hover:text-amber-700 dark:hover:text-gold"
          >
            Read Details <ArrowRight className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onAttach(story); }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-gold transition-all hover:bg-gold/20"
          >
            <Sparkles className="h-3 w-3" />
            Ask AI
          </button>
        </div>
      </div>
    </article>
  );
}

/* ═══════════════════════ Featured Card ═══════════════════════ */

interface FeaturedCardProps {
  story: Story;
  saved: boolean;
  onBookmark: (url: string) => void;
  onRead: (story: Story) => void;
  onAttach: (story: Story) => void;
}

function FeaturedCard({ story, saved, onBookmark, onRead, onAttach }: FeaturedCardProps) {
  return (
    <article
      onClick={() => onRead(story)}
      className="group relative h-[340px] cursor-pointer overflow-hidden rounded-2xl border border-gold/30 bg-surface/80 shadow-lg shadow-gold/5 transition-all duration-300 hover:border-gold/50 hover:shadow-xl hover:shadow-gold/10"
    >
      {/* Image fills the whole card as backdrop */}
      <img
        src={imageFor(story, 0)}
        alt=""
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-black/20" />

      {/* Top badges */}
      <div className="absolute left-4 top-4 flex items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-black">
          <TrendingUp className="h-3 w-3" />
          Featured
        </span>
        <CategoryBadge sector={story.sector} region={story.region} />
      </div>

      {/* Bottom content */}
      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
        <div className="flex items-center gap-2 text-[11px] text-stone-300">
          <span className="font-medium text-stone-100">{story.source}</span>
          <span className="text-stone-500">·</span>
          <span>{formatRelative(story.published_at)}</span>
          <span className="text-stone-500">·</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {readingTime(story)} min read
          </span>
        </div>

        <h2 className="mt-2 line-clamp-2 text-xl font-bold leading-tight text-white transition-colors group-hover:text-gold sm:text-2xl">
          {cleanHeadline(story.title, story.source)}
        </h2>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onRead(story); }}
            className="inline-flex items-center gap-2 rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-black shadow-sm transition-all hover:bg-gold-light hover:shadow-md active:scale-[0.98]"
          >
            Read Details <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onAttach(story); }}
            className="inline-flex items-center gap-2 rounded-lg border border-gold/50 bg-black/40 px-4 py-2 text-sm font-medium text-gold backdrop-blur-sm transition-all hover:bg-gold/15"
          >
            <Sparkles className="h-4 w-4" />
            Attach to Ask AI
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onBookmark(story.url); }}
            aria-label={saved ? "Remove bookmark" : "Bookmark story"}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg border backdrop-blur-sm transition-all",
              saved
                ? "border-gold bg-gold/20 text-gold"
                : "border-white/30 bg-black/40 text-white hover:border-gold/50 hover:text-gold",
            )}
          >
            <Bookmark className="h-4 w-4" fill={saved ? "currentColor" : "none"} />
          </button>
        </div>
      </div>
    </article>
  );
}

/* ═══════════════════════ Calendar ═══════════════════════ */

interface CalendarProps {
  selectedDate: string;
  articleDates: Set<string>;
  onSelect: (date: string) => void;
}

function Calendar({ selectedDate, articleDates, onSelect }: CalendarProps) {
  const today = useMemo(() => dateKey(new Date().toISOString()), []);

  const [viewYear, setViewYear] = useState(() => {
    if (selectedDate) return Number(selectedDate.split("-")[0]);
    return new Date().getFullYear();
  });
  const [viewMonth, setViewMonth] = useState(() => {
    if (selectedDate) return Number(selectedDate.split("-")[1]) - 1;
    return new Date().getMonth();
  });

  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const dayNames = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
  };

  const dateStr = (day: number) =>
    `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  return (
    <div className="rounded-2xl border border-line bg-surface/80 p-4 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={prevMonth}
          aria-label="Previous month"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-raised hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-sm font-semibold text-foreground">
          {monthNames[viewMonth]} {viewYear}
        </span>
        <button
          type="button"
          onClick={nextMonth}
          aria-label="Next month"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-raised hover:text-foreground"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Day headers */}
      <div className="mt-3 grid grid-cols-7 gap-0.5">
        {dayNames.map(d => (
          <span key={d} className="py-1 text-center text-[10px] font-medium uppercase text-muted-foreground">{d}</span>
        ))}
      </div>

      {/* Grid */}
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map((day, i) => {
          if (day === null) return <span key={`e-${i}`} />;
          const ds = dateStr(day);
          const isToday = ds === today;
          const isSelected = ds === selectedDate;
          const hasArticles = articleDates.has(ds);
          return (
            <button
              key={ds}
              type="button"
              onClick={() => onSelect(isSelected ? "" : ds)}
              aria-label={ds}
              aria-pressed={isSelected}
              className={cn(
                "relative flex h-8 items-center justify-center rounded-lg text-xs font-medium transition-all",
                isSelected
                  ? "bg-gold text-black font-bold"
                  : isToday
                    ? "bg-gold/20 text-amber-800 dark:text-gold ring-1 ring-inset ring-gold/50"
                    : "text-foreground hover:bg-raised",
              )}
            >
              {day}
              {hasArticles && !isSelected && (
                <span className={cn("absolute bottom-0.5 h-1 w-1 rounded-full", isToday ? "bg-gold" : "bg-gold/60")} />
              )}
            </button>
          );
        })}
      </div>

      {/* Footer */}
      <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
        <button
          type="button"
          onClick={() => onSelect("")}
          disabled={!selectedDate}
          className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Clear Filter
        </button>
        <button
          type="button"
          onClick={() => onSelect(today)}
          className="rounded-lg bg-gold/15 px-3 py-1 text-xs font-semibold text-amber-800 dark:text-gold transition-colors hover:bg-gold/25"
        >
          Today
        </button>
      </div>
    </div>
  );
}

/* ═══════════════════════ Article Detail ═══════════════════════ */

interface ArticleDetailProps {
  story: Story;
  saved: boolean;
  onBookmark: (url: string) => void;
  onAttach: (story: Story) => void;
  onBack: () => void;
}

function ArticleDetail({ story, saved, onBookmark, onAttach, onBack }: ArticleDetailProps) {
  const [summary, setSummary] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const requestRef = useRef(0);

  useEffect(() => {
    const request = ++requestRef.current;
    setSummary("");
    setSummaryError("");
    setSummaryLoading(true);
    const prompt =
      `Summarize this news article in 3-4 clear, informative sentences. ` +
      `Title: "${story.title}". Source: ${story.source}. ` +
      `Published: ${formatDate(story.published_at)}. Region: ${story.region}. URL: ${story.url}`;
    fetch(`${API_BASE}/api/ask`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ question: prompt }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || "Could not generate summary.");
        if (request === requestRef.current) setSummary(data.answer || "");
      })
      .catch((cause) => {
        if (request === requestRef.current) {
          setSummaryError(cause instanceof Error ? cause.message : "Could not generate summary.");
        }
      })
      .finally(() => {
        if (request === requestRef.current) setSummaryLoading(false);
      });
  }, [story.url, story.title, story.source, story.published_at, story.region]);

  return (
    <div className="animate-slide-in">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface/80 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-all hover:border-gold/40 hover:text-amber-700 dark:hover:text-gold"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to News
      </button>

      <article className="overflow-hidden rounded-2xl border border-line bg-surface/80 shadow-lg">
        <div className="relative aspect-[16/9] overflow-hidden sm:aspect-[21/9]">
          <img src={imageFor(story, 0)} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
          <div className="absolute bottom-4 left-4 right-4">
            <div className="flex flex-wrap items-center gap-2">
              <CategoryBadge sector={story.sector} region={story.region} />
              <span className="rounded-md bg-black/50 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                {story.region}
              </span>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 lg:p-8">
          <h1 className="text-xl font-bold leading-tight text-foreground sm:text-2xl lg:text-3xl">
            {cleanHeadline(story.title, story.source)}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
            <span className="font-semibold text-foreground/80">{story.source}</span>
            <span className="text-line-strong">·</span>
            <span>{formatDate(story.published_at)}</span>
            <span className="text-line-strong">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {readingTime(story)} min read
            </span>
          </div>

          <div className="my-5 h-px bg-gradient-to-r from-transparent via-line-strong to-transparent" />

          {/* AI-generated summary */}
          <section aria-label="AI summary">
            <div className="mb-2 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-700 dark:text-gold" />
              <h2 className="font-heading text-sm font-semibold text-foreground">AI Summary</h2>
            </div>
            {summaryLoading ? (
              <div className="flex items-center gap-2 rounded-xl border border-line bg-raised/30 p-4 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-amber-700 dark:text-gold" />
                Generating summary…
              </div>
            ) : summaryError ? (
              <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-muted-foreground">
                {summaryError}{" "}
                <a href={story.url} target="_blank" rel="noopener noreferrer" className="font-medium text-amber-700 dark:text-gold hover:underline">
                  Read the original article
                </a>
                .
              </div>
            ) : (
              <div className="rounded-xl border border-line bg-raised/40 p-4 text-sm leading-relaxed text-foreground/90 [&_p]:my-2 [&_p]:text-sm [&_p]:leading-relaxed [&_a]:text-amber-700 dark:[&_a]:text-gold [&_a]:underline-offset-2">
                <MarkdownContent content={summary} />
              </div>
            )}
          </section>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a
              href={story.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-gold px-5 py-2.5 text-sm font-semibold text-black shadow-sm transition-all hover:bg-gold-light hover:shadow-md active:scale-[0.98]"
            >
              Read Full Article <ExternalLink className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={() => onAttach(story)}
              className="inline-flex items-center gap-2 rounded-lg border border-gold/50 bg-gold/5 px-5 py-2.5 text-sm font-medium text-amber-800 dark:text-gold transition-all hover:bg-gold/15"
            >
              <Sparkles className="h-4 w-4" />
              Attach to Ask AI
            </button>
            <button
              type="button"
              onClick={() => onBookmark(story.url)}
              aria-label={saved ? "Remove bookmark" : "Bookmark story"}
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-lg border transition-all",
                saved
                  ? "border-gold bg-gold/20 text-amber-800 dark:text-gold"
                  : "border-line-strong bg-raised/50 text-muted-foreground hover:border-gold/50 hover:text-amber-700 dark:hover:text-gold",
              )}
            >
              <Bookmark className="h-4 w-4" fill={saved ? "currentColor" : "none"} />
            </button>
          </div>
        </div>
      </article>
    </div>
  );
}

/* ═══════════════════════ Main Panel ═══════════════════════ */

export default function NewsPanel({ sidebarCollapsed = false }: { sidebarCollapsed?: boolean }) {
  const dispatch = useDispatch();
  const open = useSelector((state: RootState) => state.agent.open);

  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [selectedDate, setSelectedDate] = useState("");
  const [page, setPage] = useState(0);
  const [selectedArticle, setSelectedArticle] = useState<Story | null>(null);
  const [calendarExpanded, setCalendarExpanded] = useState(false);
  const [saved, setSaved] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("sastra_saved_news") || "[]"); } catch { return []; }
  });

  const requestRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  /* ── Data fetching ── */
  const refresh = useCallback(async () => {
    const request = ++requestRef.current;
    setLoading(true);
    setError("");
    try {
      let params = "";
      if (selectedDate) {
        const start = new Date(selectedDate + "T00:00:00");
        const end = new Date(selectedDate + "T23:59:59");
        params = `?${new URLSearchParams({ start: start.toISOString(), end: end.toISOString() })}`;
      }
      const response = await fetch(`${API_BASE}/api/news/briefing${params}`, {
        headers: authHeaders(),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not load news.");
      if (request === requestRef.current) setBriefing(data);
    } catch (cause) {
      if (request === requestRef.current) setError(cause instanceof Error ? cause.message : "Could not load news.");
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    if (!open) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [open, refresh]);

  /* ── Focus search input when expanded ── */
  useEffect(() => {
    if (searchExpanded) searchInputRef.current?.focus();
  }, [searchExpanded]);

  /* ── Derived data ── */
  const categories = useMemo(() => {
    const available = new Set((briefing?.stories ?? []).map(s => s.sector || "general"));
    const preferred = ["general", "politics", "business", "technology", "agriculture", "sports", "health", "education", "environment", "culture", "world"];
    return ["all", ...preferred.filter(c => available.has(c)), ...[...available].filter(c => !preferred.includes(c)).sort()];
  }, [briefing]);

  const articleDates = useMemo(() => {
    const set = new Set<string>();
    for (const s of briefing?.stories ?? []) {
      const key = dateKey(s.published_at);
      if (key) set.add(key);
    }
    return set;
  }, [briefing]);

  const filtered = useMemo(() => {
    return (briefing?.stories ?? [])
      .filter(s => {
        if (category !== "all" && (s.sector || "general") !== category) return false;
        if (selectedDate && dateKey(s.published_at) !== selectedDate) return false;
        if (query.trim()) {
          const q = query.trim().toLowerCase();
          if (!`${s.title} ${s.source} ${s.sector ?? ""}`.toLowerCase().includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at));
  }, [briefing, category, query, selectedDate]);

  const featured = filtered[0] ?? null;
  const latest = filtered.slice(1);
  const trending = useMemo(() => {
    const now = Date.now();
    return [...filtered]
      .filter(s => now - Date.parse(s.published_at) < 24 * 60 * 60 * 1000)
      .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))
      .slice(0, 4);
  }, [filtered]);

  const pages = Math.max(1, Math.ceil(latest.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  const shown = latest.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  /* ── Actions ── */
  const toggleSaved = useCallback((url: string) => {
    setSaved(prev => {
      const next = prev.includes(url) ? prev.filter(u => u !== url) : [...prev, url];
      localStorage.setItem("sastra_saved_news", JSON.stringify(next));
      return next;
    });
  }, []);

  const handleAttach = useCallback((story: Story) => {
    dispatch(setPanelOpen(false));
    navigate({ name: "chat" });
    const prompt = `Summarize this news article: "${story.title}" (${story.source}). Source: ${story.url}`;
    window.dispatchEvent(new CustomEvent("cambo-ask", { detail: { prompt } }));
  }, [dispatch]);

  const handleRead = useCallback((story: Story) => setSelectedArticle(story), []);
  const handleBack = useCallback(() => setSelectedArticle(null), []);

  const toggleSearch = () => {
    setSearchExpanded(v => !v);
    if (searchExpanded) setQuery("");
  };

  const handleSelectDate = useCallback((date: string) => {
    setSelectedDate(date);
    setPage(0);
  }, []);

  if (!open) return null;

  const calendar = (
    <Calendar selectedDate={selectedDate} articleDates={articleDates} onSelect={handleSelectDate} />
  );

  return (
    <div
      className={cn(
        "fixed inset-y-0 right-0 left-0 z-30 flex min-w-0 flex-col bg-background text-foreground",
        sidebarCollapsed ? "md:left-0" : "md:left-72",
      )}
    >
      <main className="min-w-0 flex-1 overflow-y-auto scrollbar-thin">
        <div className="mx-auto max-w-[1400px] px-3 pb-12 pt-4 sm:px-5 lg:px-6">
          {/* ── Top Bar: Title + Search ── */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold/15 text-amber-700 dark:text-gold">
                <Newspaper className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h1 className="font-heading text-lg font-bold leading-none text-foreground truncate">News</h1>
                <p className="mt-0.5 text-[11px] text-muted-foreground truncate">Latest stories & updates</p>
              </div>
            </div>

            {/* Search + Refresh */}
            <div className="flex items-center gap-2">
              <div
                className={cn(
                  "flex shrink-0 items-center overflow-hidden rounded-xl border transition-all duration-300 ease-in-out sm:w-64 sm:border-line-strong sm:bg-surface",
                  searchExpanded
                    ? "w-48 border-gold/50 bg-surface"
                    : "h-9 w-9 sm:h-9 border-line-strong bg-surface",
                )}
              >
                <button
                  type="button"
                  onClick={toggleSearch}
                  aria-label={searchExpanded ? "Close search" : "Search news"}
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center transition-colors sm:pointer-events-none",
                    searchExpanded ? "text-amber-700 dark:text-gold" : "text-muted-foreground hover:text-amber-700 dark:hover:text-gold",
                  )}
                >
                  {searchExpanded ? <X className="h-4 w-4 sm:hidden" /> : <Search className="h-4 w-4" />}
                  {searchExpanded && <Search className="hidden h-4 w-4 sm:block text-amber-700 dark:text-gold" />}
                </button>
                <input
                  ref={searchInputRef}
                  type="search"
                  value={query}
                  onChange={e => { setQuery(e.target.value); setPage(0); }}
                  placeholder="Search news..."
                  className={cn(
                    "min-w-0 flex-1 bg-transparent pr-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none sm:block",
                    searchExpanded ? "block" : "hidden",
                  )}
                />
              </div>
              <button
                type="button"
                onClick={() => void refresh()}
                disabled={loading}
                aria-label="Refresh news"
                title="Refresh news"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-surface text-muted-foreground transition-colors hover:border-gold/50 hover:text-amber-700 dark:hover:text-gold disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={cn("h-4 w-4", loading && "animate-spin text-amber-700 dark:text-gold")} />
              </button>
            </div>
          </div>

          {/* ── Category Filters ── */}
          <div
            className="mt-4 flex gap-1.5 overflow-x-auto pb-1 scrollbar-none"
            role="group"
            aria-label="News categories"
          >
            {categories.map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => { setCategory(cat); setPage(0); }}
                aria-pressed={category === cat}
                className={cn(
                  "shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-all",
                  category === cat
                    ? "bg-gold text-black shadow-sm"
                    : "border border-line bg-surface/60 text-muted-foreground hover:border-gold/30 hover:text-foreground",
                )}
              >
                {cat === "all" ? "All News" : cat}
              </button>
            ))}
          </div>

          {/* ── Active date filter chip ── */}
          {selectedDate && (
            <div className="mt-3 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-gold">
                <CalendarDays className="h-3.5 w-3.5" />
                {new Date(selectedDate + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
                <button
                  type="button"
                  onClick={() => handleSelectDate("")}
                  aria-label="Clear date filter"
                  className="ml-0.5 rounded-full p-0.5 hover:bg-gold/30"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            </div>
          )}

          {/* ── States ── */}
          {error && (
            <div role="alert" className="mt-5 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
              {error}
            </div>
          )}
          {loading && !briefing && (
            <div className="flex items-center justify-center gap-2 py-20 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin text-amber-700 dark:text-gold" />
              <span className="text-sm">Loading news…</span>
            </div>
          )}
          {!loading && filtered.length === 0 && !error && (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Newspaper className="h-8 w-8 text-muted-foreground/50" />
              <p className="mt-3 text-sm text-muted-foreground">No stories match your filters.</p>
            </div>
          )}

          {/* ── Article Detail View ── */}
          {selectedArticle && (
            <div className="mt-5">
              <ArticleDetail
                story={selectedArticle}
                saved={saved.includes(selectedArticle.url)}
                onBookmark={toggleSaved}
                onAttach={handleAttach}
                onBack={handleBack}
              />
            </div>
          )}

          {/* ── Dashboard View ── */}
          {!selectedArticle && filtered.length > 0 && (
            <div className="mt-5 grid gap-6 lg:grid-cols-[3fr_1fr]">
              {/* ── Left column: Featured + Latest (75%) ── */}
              <div className="min-w-0 space-y-6">
                {featured && (
                  <FeaturedCard
                    story={featured}
                    saved={saved.includes(featured.url)}
                    onBookmark={toggleSaved}
                    onRead={handleRead}
                    onAttach={handleAttach}
                  />
                )}

                <section>
                  <div className="mb-3 flex items-center gap-2">
                    <h2 className="font-heading text-base font-semibold text-foreground">Latest News</h2>
                    {pages > 1 && (
                      <span className="text-[10px] text-muted-foreground">Page {currentPage + 1}/{pages}</span>
                    )}
                  </div>
                  {shown.length > 0 ? (
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {shown.map((story, i) => (
                        <NewsCard
                          key={story.url}
                          story={story}
                          index={currentPage * PAGE_SIZE + i + 1}
                          saved={saved.includes(story.url)}
                          onBookmark={toggleSaved}
                          onRead={handleRead}
                          onAttach={handleAttach}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="py-8 text-center text-sm text-muted-foreground">More news coming soon.</p>
                  )}

                  {pages > 1 && (
                    <nav className="mt-4 flex items-center justify-center gap-1.5" aria-label="News pages">
                      <button
                        type="button"
                        disabled={currentPage === 0}
                        onClick={() => setPage(p => Math.max(0, p - 1))}
                        aria-label="Previous page"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-line-strong bg-surface text-muted-foreground transition-all hover:border-gold/40 hover:text-amber-700 dark:hover:text-gold disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      {Array.from({ length: pages }, (_, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setPage(i)}
                          aria-label={`Page ${i + 1}`}
                          aria-current={currentPage === i ? "page" : undefined}
                          className={cn(
                            "h-8 min-w-[2rem] rounded-lg px-2 text-xs font-medium transition-all",
                            currentPage === i
                              ? "bg-gold text-black"
                              : "border border-line-strong bg-surface text-muted-foreground hover:border-gold/40 hover:text-foreground",
                          )}
                        >
                          {i + 1}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={currentPage >= pages - 1}
                        onClick={() => setPage(p => Math.min(pages - 1, p + 1))}
                        aria-label="Next page"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-line-strong bg-surface text-muted-foreground transition-all hover:border-gold/40 hover:text-amber-700 dark:hover:text-gold disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </nav>
                  )}
                </section>
              </div>

              {/* ── Right column: Calendar + Trending (25%, sticky) ── */}
              <aside className="min-w-0 lg:sticky lg:top-4 lg:self-start">
                {/* Mobile: collapsible calendar toggle */}
                <button
                  type="button"
                  onClick={() => setCalendarExpanded(v => !v)}
                  className="mb-3 flex w-full items-center justify-between rounded-xl border border-line bg-surface/80 px-4 py-2.5 text-sm font-medium text-foreground lg:hidden"
                >
                  <span className="inline-flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-amber-700 dark:text-gold" />
                    Filter by Date
                  </span>
                  <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", calendarExpanded && "rotate-180")} />
                </button>

                {/* Calendar — always visible on desktop, collapsible on mobile */}
                <div className={cn(calendarExpanded ? "block" : "hidden lg:block")}>
                  {calendar}
                </div>

                {/* Trending */}
                {trending.length > 0 && (
                  <div className="mt-4">
                    <div className="mb-3 flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-amber-700 dark:text-gold" />
                      <h2 className="font-heading text-base font-semibold text-foreground">Trending</h2>
                    </div>
                    <div className="space-y-2">
                      {trending.map((story, i) => (
                        <button
                          key={story.url}
                          type="button"
                          onClick={() => handleRead(story)}
                          className="group flex w-full items-start gap-2.5 rounded-xl border border-line bg-surface/60 p-3 text-left transition-all hover:border-gold/30 hover:bg-surface"
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-gold/15 text-[11px] font-bold text-amber-800 dark:text-gold">
                            {i + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-xs font-medium leading-snug text-foreground group-hover:text-amber-700 dark:group-hover:text-gold">
                              {cleanHeadline(story.title, story.source)}
                            </p>
                            <p className="mt-1 text-[10px] text-muted-foreground">
                              {story.source} · {formatRelative(story.published_at)}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </aside>
            </div>
          )}

          {/* ── Footer ── */}
          {briefing && (
            <p className="mt-8 text-center text-[10px] text-muted-foreground">
              Updated {new Date(briefing.fetched_at).toLocaleString()} · Refreshes every 15 minutes
            </p>
          )}
        </div>
      </main>
    </div>
  );
}