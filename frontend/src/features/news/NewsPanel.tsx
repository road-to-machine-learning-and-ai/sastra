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
  CheckCircle2,
  ExternalLink,
  FileText,
  Info,
  Languages,
  Quote,
  ShieldCheck,
  Loader2,
  Newspaper,
  Play,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { API_BASE, authHeaders } from "../../config/api";
import type { Locale } from "../../i18n/translations";
import { useTranslation } from "../../i18n/useTranslation";
import { SidebarToggle } from "../../components/SidebarToggle";
import { navigate } from "../../lib/route";
import { cn } from "../../lib/utils";
import type { RootState } from "../../store";
import { setPanelOpen } from "../agent/agentSlice";

/* ────────────────────────── Types ────────────────────────── */

type Story = {
  /** Stored story id (sha256 of the URL); used to fetch its summary. */
  id?: string;
  title: string;
  url: string;
  source: string;
  published_at: string;
  region: "Cambodia" | "World";
  sector?: string;
  /** Headline language: "km" for the Khmer-language press. */
  language?: "km" | "en";
  /** The server has (or can read) the article, so opening the story gives a real summary. */
  readable?: boolean;
  /** The story comes with a video. */
  has_video?: boolean;
  /** The story's own photo (from its feed or article page), or "" when there's none yet. */
  image_url?: string;
  /** The publisher's short description from its feed, or "". */
  excerpt?: string;
};
type Briefing = { fetched_at: string; stories: Story[] };
type LanguageFilter = "all" | "km" | "en";

/**
 * A summary readers can check: a short gist plus key points, each with the quote from the
 * article it came from (the server drops points whose quote isn't in the article). When only
 * the headline could be read, gist and points are empty.
 */
type Summary = {
  /** Gist and points as plain text (sent to chat by "Ask AI"). */
  summary: string;
  /** The headline in the reader's language when the original is in another one, else "". */
  headline: string;
  gist: string;
  points: { text: string; quote: string }[];
  /** Every point was matched to the article text, and none had to be dropped. */
  checked: boolean;
  /** What the summary was written from; "headline" means the article couldn't be read. */
  basis: "article" | "excerpt" | "headline";
  article_url: string;
  /** The article's own photo, or "". */
  image_url: string;
  source_language: "km" | "en";
  language: string;
  /** Other outlets' reports of the same story. */
  related: Story[];
  /** The story's own videos: player URLs (YouTube, Vimeo, Dailymotion, Facebook) or video files. */
  videos?: string[];
  /** The article's first paragraphs (the rest is on the publisher's site), or "". */
  opening?: string;
};

/* ──────────────────────── Constants ──────────────────────── */

const IMAGES = [
  "/images/cards/card-angkor.webp",
  "/images/cards/card-economy.webp",
  "/images/cards/card-tech.webp",
  "/images/cards/card-language.webp",
  "/images/cards/card-history.webp",
];
const PAGE_SIZE = 9;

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

/** The same colours with text dark enough to read on the page background (light theme). */
const CATEGORY_COLORS_PLAIN: Record<string, string> = {
  general: "bg-stone-500/10 text-stone-700 border-stone-500/30 dark:text-stone-300",
  politics: "bg-amber-500/10 text-amber-800 border-amber-500/40 dark:text-amber-300",
  business: "bg-emerald-500/10 text-emerald-800 border-emerald-500/40 dark:text-emerald-300",
  startups: "bg-yellow-500/10 text-yellow-800 border-yellow-500/40 dark:text-yellow-300",
  technology: "bg-teal-500/10 text-teal-800 border-teal-500/40 dark:text-teal-300",
  agriculture: "bg-lime-500/10 text-lime-800 border-lime-500/40 dark:text-lime-300",
  sports: "bg-orange-500/10 text-orange-800 border-orange-500/40 dark:text-orange-300",
  health: "bg-rose-500/10 text-rose-800 border-rose-500/40 dark:text-rose-300",
  education: "bg-yellow-600/10 text-yellow-800 border-yellow-600/40 dark:text-yellow-300",
  environment: "bg-teal-600/10 text-teal-800 border-teal-600/40 dark:text-teal-300",
  culture: "bg-amber-600/10 text-amber-800 border-amber-600/40 dark:text-amber-300",
  world: "bg-stone-400/10 text-stone-700 border-stone-400/40 dark:text-stone-300",
  region: "bg-yellow-700/10 text-yellow-800 border-yellow-700/40 dark:text-yellow-300",
  government: "bg-red-500/10 text-red-800 border-red-500/40 dark:text-red-300",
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

/** The story's own photo when it has a usable one (https only: the page never loads plain http). */
function ownPhoto(story: Story): string {
  return story.image_url && /^https:\/\//i.test(story.image_url) ? story.image_url : "";
}

/**
 * The story's own photo; without one (e.g. a Google News headline) or if it won't load, the
 * section's artwork. Publishers' photos load without a referrer, so sites that block other
 * sites' pages from showing them still serve them.
 */
function StoryImage({ story, index, className, eager = false }: { story: Story; index: number; className: string; eager?: boolean }) {
  const own = ownPhoto(story);
  const [failed, setFailed] = useState(false);
  const real = !!own && !failed;
  return (
    <img
      src={real ? own : imageFor(story, index)}
      alt=""
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy={real ? "no-referrer" : undefined}
      onError={real ? () => setFailed(true) : undefined}
      className={className}
    />
  );
}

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

const LOCALE_TAGS: Record<Locale, string> = { km: "km-KH", en: "en-US", fr: "fr-FR", zh: "zh-CN" };

/** Fill "{name}" placeholders in a translated string. */
function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
}

function formatDate(iso: string, locale: Locale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(LOCALE_TAGS[locale], { month: "short", day: "numeric", year: "numeric" });
}

function formatRelative(iso: string, locale: Locale, justNow: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return justNow;
  if (mins >= 7 * 24 * 60) return formatDate(iso, locale);
  try {
    const rtf = new Intl.RelativeTimeFormat(LOCALE_TAGS[locale], { numeric: "auto", style: "short" });
    if (mins < 60) return rtf.format(-mins, "minute");
    if (mins < 24 * 60) return rtf.format(-Math.floor(mins / 60), "hour");
    return rtf.format(-Math.floor(mins / (24 * 60)), "day");
  } catch {
    return formatDate(iso, locale);
  }
}

/** One request per story and language, shared by the detail view and "Ask AI". */
const summaryRequests = new Map<string, Promise<Summary>>();

function fetchSummary(storyId: string, locale: Locale): Promise<Summary> {
  const key = `${storyId}:${locale}`;
  let request = summaryRequests.get(key);
  if (!request) {
    request = fetch(`${API_BASE}/api/news/stories/${storyId}/summary?language=${locale}`, { headers: authHeaders() })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || "");
        return data as Summary;
      });
    request.catch(() => summaryRequests.delete(key)); // a failure can be retried
    summaryRequests.set(key, request);
  }
  return request;
}

function dateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* ═══════════════════════ Video ═══════════════════════ */

/** Players the news page embeds, by host and path. Checked here too: never embed whatever the server sends. */
const VIDEO_PLAYERS: [host: string, pathPrefix: string][] = [
  ["www.youtube-nocookie.com", "/embed/"],
  ["player.vimeo.com", "/video/"],
  ["www.dailymotion.com", "/embed/video/"],
  ["www.facebook.com", "/plugins/video.php"],
];

/** How to play a video URL: in an embedded player, with the browser's own player, or not at all. */
function videoKind(url: string): "player" | "file" | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (VIDEO_PLAYERS.some(([host, path]) => parsed.hostname === host && parsed.pathname.startsWith(path))) return "player";
  return /\.(mp4|webm|m4v)$/i.test(parsed.pathname) ? "file" : null;
}

function VideoPlayer({ url, title, poster }: { url: string; title: string; poster?: string }) {
  const kind = videoKind(url);
  if (kind === "player") {
    return (
      <iframe
        src={url}
        title={title}
        loading="lazy"
        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen
        // YouTube refuses to play embeds that send no referrer.
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
        className="h-full w-full border-0"
      />
    );
  }
  if (kind === "file") {
    return (
      <video src={url} title={title} poster={poster || undefined} controls playsInline preload="metadata" className="h-full w-full bg-black object-contain" />
    );
  }
  return null;
}

function VideoBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur-sm">
      <Play className="h-3 w-3" fill="currentColor" aria-hidden="true" />
      {label}
    </span>
  );
}

/* ═══════════════════════ Category Badge ═══════════════════════ */

/** `plain`: on the page background rather than over a dark photo. */
function CategoryBadge({ sector, region, plain = false }: { sector?: string; region: string; plain?: boolean }) {
  const { t } = useTranslation();
  const key = (sector || "general").toLowerCase();
  const colors = plain ? CATEGORY_COLORS_PLAIN : CATEGORY_COLORS;
  const color = colors[key] || colors.general;
  const label = t.newsPanel.categories[key] || sector || region;
  return (
    <span className={cn("inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide", !plain && "backdrop-blur-sm", color)}>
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
  const { t, locale } = useTranslation();
  const tn = t.newsPanel;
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
        <StoryImage
          key={story.image_url}
          story={story}
          index={index}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
        <div className="absolute left-3 top-3">
          <CategoryBadge sector={story.sector} region={story.region} />
        </div>
        {story.has_video && (
          <div className="absolute bottom-3 left-3">
            <VideoBadge label={tn.video} />
          </div>
        )}
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onBookmark(story.url); }}
          aria-label={saved ? tn.removeBookmark : tn.bookmark}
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
        <h3 className={cn(
          "line-clamp-2 text-sm font-semibold leading-snug text-foreground transition-colors group-hover:text-amber-700 dark:group-hover:text-gold",
          story.language === "km" && "font-khmer leading-relaxed",
        )}>
          {cleanHeadline(story.title, story.source)}
        </h3>

        {/* Meta */}
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground/70">{story.source}</span>
          <span className="text-line-strong">·</span>
          <span>{formatRelative(story.published_at, locale, tn.justNow)}</span>
        </div>

        {/* Actions */}
        <div className="mt-auto flex items-center gap-2 pt-3">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onRead(story); }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-raised/50 px-3 py-1.5 text-xs font-medium text-foreground transition-all hover:border-gold/50 hover:bg-gold/10 hover:text-amber-700 dark:hover:text-gold"
          >
            {tn.readDetails} <ArrowRight className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onAttach(story); }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-gold transition-all hover:bg-gold/20"
          >
            <Sparkles className="h-3 w-3" />
            {tn.askAI}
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
  const { t, locale } = useTranslation();
  const tn = t.newsPanel;
  return (
    <article
      onClick={() => onRead(story)}
      className="group relative h-[340px] cursor-pointer overflow-hidden rounded-2xl border border-gold/30 bg-surface/80 shadow-lg shadow-gold/5 transition-all duration-300 hover:border-gold/50 hover:shadow-xl hover:shadow-gold/10"
    >
      {/* Image fills the whole card as backdrop */}
      <StoryImage
        key={story.image_url}
        story={story}
        index={0}
        eager
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-black/20" />

      {/* Top badges */}
      <div className="absolute left-4 top-4 flex items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-black">
          <TrendingUp className="h-3 w-3" />
          {tn.featured}
        </span>
        <CategoryBadge sector={story.sector} region={story.region} />
        {story.has_video && <VideoBadge label={tn.video} />}
      </div>

      {/* Bottom content */}
      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
        <div className="flex items-center gap-2 text-[11px] text-stone-300">
          <span className="font-medium text-stone-100">{story.source}</span>
          <span className="text-stone-500">·</span>
          <span>{formatRelative(story.published_at, locale, tn.justNow)}</span>
        </div>

        <h2 className={cn(
          "mt-2 line-clamp-2 text-xl font-bold leading-tight text-white transition-colors group-hover:text-gold sm:text-2xl",
          story.language === "km" && "font-khmer leading-snug",
        )}>
          {cleanHeadline(story.title, story.source)}
        </h2>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onRead(story); }}
            className="inline-flex items-center gap-2 rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-black shadow-sm transition-all hover:bg-gold-light hover:shadow-md active:scale-[0.98]"
          >
            {tn.readDetails} <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onAttach(story); }}
            className="inline-flex items-center gap-2 rounded-lg border border-gold/50 bg-black/40 px-4 py-2 text-sm font-medium text-gold backdrop-blur-sm transition-all hover:bg-gold/15"
          >
            <Sparkles className="h-4 w-4" />
            {tn.askAI}
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onBookmark(story.url); }}
            aria-label={saved ? tn.removeBookmark : tn.bookmark}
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
  const { t, locale } = useTranslation();
  const tn = t.newsPanel;
  const today = useMemo(() => dateKey(new Date().toISOString()), []);

  const [viewYear, setViewYear] = useState(() => {
    if (selectedDate) return Number(selectedDate.split("-")[0]);
    return new Date().getFullYear();
  });
  const [viewMonth, setViewMonth] = useState(() => {
    if (selectedDate) return Number(selectedDate.split("-")[1]) - 1;
    return new Date().getMonth();
  });

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString(LOCALE_TAGS[locale], { month: "long", year: "numeric" });
  // 2023-01-01 was a Sunday: format the seven days that follow it.
  const dayNames = useMemo(
    () => Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(LOCALE_TAGS[locale], { weekday: "narrow" })),
    [locale],
  );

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
          aria-label={tn.prevMonth}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-raised hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-sm font-semibold text-foreground">
          {monthLabel}
        </span>
        <button
          type="button"
          onClick={nextMonth}
          aria-label={tn.nextMonth}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-raised hover:text-foreground"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Day headers */}
      <div className="mt-3 grid grid-cols-7 gap-0.5">
        {dayNames.map((d, i) => (
          <span key={i} className="py-1 text-center text-[10px] font-medium uppercase text-muted-foreground">{d}</span>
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
          {tn.clearFilter}
        </button>
        <button
          type="button"
          onClick={() => onSelect(today)}
          className="rounded-lg bg-gold/15 px-3 py-1 text-xs font-semibold text-amber-800 dark:text-gold transition-colors hover:bg-gold/25"
        >
          {tn.today}
        </button>
      </div>
    </div>
  );
}

/* ═══════════════════════ Article Detail ═══════════════════════ */

interface ArticleDetailProps {
  story: Story;
  saved: boolean;
  /** Other stories to read next: same category first (see NewsPanel). */
  related: Story[];
  onBookmark: (url: string) => void;
  onAttach: (story: Story) => void;
  onRead: (story: Story) => void;
  onBack: () => void;
  /** Back to the list, showing this story's category. */
  onViewAll: () => void;
}

function siteName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

const isKhmerText = (text: string) => /[ក-៿]/.test(text);
const ICON_BUTTON =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-surface text-muted-foreground transition-colors hover:border-gold/50 hover:text-amber-700 dark:hover:text-gold";

/** Grey lines standing in for text that is on its way. */
function SkeletonLines({ label, lines = 4 }: { label: string; lines?: number }) {
  return (
    <div className="rounded-xl bg-raised/60 p-5 sm:p-6" aria-busy="true">
      <p className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin text-amber-700 dark:text-gold" aria-hidden="true" />
        {label}
      </p>
      <div className="space-y-3" aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => (
          <div key={i} className="h-3.5 rounded bg-line motion-safe:animate-pulse" style={{ width: `${[96, 88, 92, 64][i % 4]}%` }} />
        ))}
      </div>
    </div>
  );
}

function ArticleDetail({ story, saved, related, onBookmark, onAttach, onRead, onBack, onViewAll }: ArticleDetailProps) {
  const { t, locale } = useTranslation();
  const tn = t.newsPanel;
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [showQuotes, setShowQuotes] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [tab, setTab] = useState<"summary" | "article">("summary");
  const requestRef = useRef(0);
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const request = ++requestRef.current;
    topRef.current?.scrollIntoView?.({ block: "start" }); // e.g. after opening a related story
    setSummary(null);
    setSummaryError("");
    setSummaryLoading(true);
    setShowQuotes(false);
    setImageFailed(false);
    setImageLoaded(false);
    setTab("summary");
    if (!story.id) {
      setSummaryError(tn.summaryFailed);
      setSummaryLoading(false);
      return;
    }
    fetchSummary(story.id, locale)
      .then((data) => { if (request === requestRef.current) setSummary(data); })
      .catch((cause) => {
        if (request === requestRef.current) setSummaryError((cause instanceof Error && cause.message) || tn.summaryFailed);
      })
      .finally(() => { if (request === requestRef.current) setSummaryLoading(false); });
  }, [story.id, locale, tn.summaryFailed]);

  const articleUrl = summary?.article_url || story.url;
  const site = siteName(summary?.article_url || "") || story.source;
  const languageName = (code: string) => (code === "km" ? tn.langKhmer : tn.langEnglish);
  const translated = summary && summary.basis !== "headline" && summary.source_language !== locale;
  const summaryKhmer = locale === "km";
  // The photo the card showed, at once; else the one found while reading the article.
  const storyPhoto = ownPhoto(story) || summary?.image_url || "";
  const photo = storyPhoto && !imageFailed ? storyPhoto : "";
  const videos = (summary?.videos ?? []).filter((url) => videoKind(url) !== null);
  const hasMedia = videos.length > 0 || !!photo;
  const headline = cleanHeadline(story.title, story.source);
  const opening = summary?.opening?.trim() ?? "";

  const share = async () => {
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: headline, url: articleUrl });
        return;
      }
      await navigator.clipboard.writeText(articleUrl);
      toast.success(tn.linkCopied);
    } catch (error) {
      if ((error as { name?: string })?.name !== "AbortError") toast.error(tn.shareFailed);
    }
  };

  const readOriginalLink = (
    <a href={articleUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-amber-700 dark:text-gold hover:underline">
      {tn.readOriginal}
    </a>
  );

  return (
    <div ref={topRef} className="animate-slide-in scroll-mt-4">
      <button
        type="button"
        onClick={onBack}
        className="mb-5 inline-flex items-center gap-1.5 rounded-xl border border-line-strong bg-surface/80 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-all hover:border-gold/40 hover:text-amber-700 dark:hover:text-gold"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {tn.back}
      </button>

      {/* The story at a glance: its photo (40%) beside the headline and actions (60%). */}
      <article className={cn("grid gap-6", hasMedia && "lg:grid-cols-[2fr_3fr]")}>
        {hasMedia && (
          <div className="min-w-0">
            {videos.length > 0 ? (
              // The story's own video, credited, in place of its photo.
              <figure className="overflow-hidden rounded-xl bg-black">
                <div className="relative aspect-video w-full">
                  <VideoPlayer url={videos[0]} title={headline} poster={photo} />
                </div>
                <figcaption className="px-3 py-1.5 text-right text-[10px] text-white/80">
                  {fill(tn.videoCredit, { source: story.source })}
                </figcaption>
              </figure>
            ) : (
              // The article's own photo, credited. No stock picture: an unrelated image misleads.
              <figure className={cn("relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-raised", !imageLoaded && "motion-safe:animate-pulse")}>
                <img
                  src={photo}
                  alt=""
                  referrerPolicy="no-referrer"
                  onLoad={() => setImageLoaded(true)}
                  onError={() => setImageFailed(true)}
                  className="h-full w-full object-cover"
                />
                <figcaption className="absolute bottom-2 right-2 rounded-md bg-black/55 px-2 py-0.5 text-[10px] text-white/90 backdrop-blur-sm">
                  {fill(tn.photoCredit, { source: story.source })}
                </figcaption>
              </figure>
            )}
          </div>
        )}

        <div className="min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <CategoryBadge sector={story.sector} region={story.region} plain />
              <span className="rounded-md border border-line-strong px-2 py-0.5 text-[10px] font-medium text-foreground/70">
                {tn.regions[story.region] ?? story.region}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => onBookmark(story.url)}
                aria-label={saved ? tn.removeBookmark : tn.bookmark}
                title={saved ? tn.removeBookmark : tn.bookmark}
                aria-pressed={saved}
                className={cn(ICON_BUTTON, saved && "border-gold bg-gold/15 text-amber-800 dark:text-gold")}
              >
                <Bookmark className="h-4 w-4" fill={saved ? "currentColor" : "none"} />
              </button>
              <button type="button" onClick={() => void share()} aria-label={tn.share} title={tn.share} className={ICON_BUTTON}>
                <Share2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          <h1 className={cn(
            "mt-3 text-2xl font-bold leading-tight text-foreground lg:text-[1.75rem]",
            // Khmer stacks vowels and subscripts above and below the line: give them room.
            story.language === "km" && "font-khmer leading-[1.6]",
          )}>
            {headline}
          </h1>
          {summary?.headline && (
            <div className="mt-3">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                {tn.translation}
              </p>
              <p className={cn("mt-1 text-base text-foreground/80 sm:text-lg", summaryKhmer ? "font-khmer leading-relaxed" : "leading-snug")}>
                {summary.headline}
              </p>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
            <span className="font-semibold text-foreground/80">{story.source}</span>
            <span className="text-line-strong">·</span>
            <time dateTime={story.published_at}>{formatDate(story.published_at, locale)}</time>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onAttach(story)}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 focus-visible:ring-offset-basalt active:scale-[0.98] dark:bg-orange-500 dark:hover:bg-orange-600"
            >
              <Sparkles className="h-4 w-4" />
              {tn.askAboutNews}
            </button>
            <a
              href={articleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-line-strong bg-surface px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-gold/50 hover:text-amber-700 dark:hover:text-gold"
            >
              <ExternalLink className="h-4 w-4" />
              {tn.readOriginalShort}
            </a>
          </div>
        </div>
      </article>

      {/* AI Summary (the default) and the article itself */}
      <div role="tablist" aria-label={tn.aiSummary} className="mt-8 flex gap-1 border-b border-line">
        {([["summary", Sparkles, tn.aiSummary], ["article", FileText, tn.fullArticle]] as const).map(([id, Icon, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`news-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`news-panel-${id}`}
            onClick={() => setTab(id)}
            className={cn(
              "-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
              tab === id
                ? "border-orange-600 text-orange-700 dark:border-orange-500 dark:text-orange-400"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`news-panel-${tab}`} aria-labelledby={`news-tab-${tab}`} className="mt-5">
        {tab === "summary" ? (
          // AI summary: a gist, then key points that each trace back to a quote in the article.
          summaryLoading ? (
            <SkeletonLines label={tn.generating} />
          ) : summaryError || !summary ? (
            <div className="rounded-xl bg-destructive/5 p-4 text-sm text-muted-foreground">
              {summaryError || tn.summaryFailed}{" "}
              <a href={story.url} target="_blank" rel="noopener noreferrer" className="font-medium text-amber-700 dark:text-gold hover:underline">
                {tn.readOriginal}
              </a>
            </div>
          ) : summary.basis === "headline" ? (
            // Only the headline could be read: say so plainly rather than restate it as a "summary".
            <div role="note" className="flex items-start gap-2.5 rounded-xl bg-raised/60 p-4 text-sm text-foreground/80">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-gold" aria-hidden="true" />
              <p className="leading-relaxed">{tn.basisHeadline} {readOriginalLink}</p>
            </div>
          ) : (
            <div className={cn("rounded-xl bg-raised/60 p-5 sm:p-6 [&>*]:max-w-5xl", summaryKhmer && "font-khmer")}>
              <p className={cn("text-[17px] font-medium text-foreground", summaryKhmer ? "leading-loose" : "leading-relaxed")}>
                {summary.gist}
              </p>

              {summary.points.length > 0 && (
                <>
                  <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tn.keyPoints}</h3>
                  <ul className="mt-2.5 space-y-3">
                    {summary.points.map((point, i) => (
                      <li key={i} className="flex gap-2.5">
                        <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className={cn("text-[15px] text-foreground/90", summaryKhmer ? "leading-loose" : "leading-relaxed")}>{point.text}</p>
                          {showQuotes && (
                            <blockquote className={cn(
                              "mt-1.5 border-l-2 border-gold/60 pl-3 text-xs text-muted-foreground",
                              summary.source_language === "km" ? "font-khmer leading-loose" : "italic leading-relaxed",
                            )}>
                              <span className="mr-1 font-semibold not-italic text-foreground/70">{tn.fromArticle}:</span>
                              «{point.quote}»
                            </blockquote>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => setShowQuotes((v) => !v)}
                    aria-expanded={showQuotes}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-gold/50 hover:text-amber-700 dark:hover:text-gold"
                  >
                    <Quote className="h-3.5 w-3.5" />
                    {showQuotes ? tn.hideSources : tn.showSources}
                  </button>
                </>
              )}

              {/* Where this summary comes from, and how far to trust it */}
              <div className="mt-5 space-y-1.5 border-t border-line pt-3 text-xs text-muted-foreground">
                {!summary.checked && (
                  <p role="note" className="flex items-start gap-1.5 text-amber-800 dark:text-amber-300">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {tn.unchecked}
                  </p>
                )}
                <p className="flex items-start gap-1.5">
                  {summary.basis === "article" ? (
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-gold" />
                  )}
                  <span>
                    {summary.basis === "article" ? fill(tn.basisArticle, { site }) : tn.basisExcerpt}
                    {translated && <> {fill(tn.translatedFrom, { language: languageName(summary.source_language) })}</>}
                  </span>
                </p>
                <p className="pl-5">{tn.aiCaution}</p>
              </div>
            </div>
          )
        ) : summaryLoading ? (
          <SkeletonLines label={tn.generating} lines={5} />
        ) : opening ? (
          // Only the opening: the article belongs to its publisher, so the rest is read there.
          <div className="rounded-xl bg-raised/60 p-5 sm:p-6 [&>*]:max-w-5xl">
            <div className={cn("space-y-4 text-[16px] text-foreground/90", isKhmerText(opening) ? "font-khmer leading-loose" : "leading-relaxed")}>
              {opening.split("\n\n").map((paragraph, i) => <p key={i}>{paragraph}</p>)}
            </div>
            <p className="mt-5 text-xs text-muted-foreground">{fill(tn.openingNote, { source: story.source })}</p>
            <a
              href={articleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-2 rounded-xl border border-orange-600/40 px-4 py-2 text-sm font-medium text-orange-700 transition-colors hover:bg-orange-600/10 dark:border-orange-500/40 dark:text-orange-400"
            >
              {fill(tn.continueReading, { source: story.source })}
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        ) : (
          <div role="note" className="flex items-start gap-2.5 rounded-xl bg-raised/60 p-4 text-sm text-foreground/80">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-gold" aria-hidden="true" />
            <p className="leading-relaxed">
              {fill(tn.noOpening, { source: story.source })}{" "}
              <a href={articleUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-amber-700 dark:text-gold hover:underline">
                {tn.readOriginalShort}
              </a>
            </p>
          </div>
        )}
      </div>

      {/* Any further videos from the article */}
      {videos.length > 1 && (
        <section className="mt-8" aria-label={tn.moreVideos}>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tn.moreVideos}</h3>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {videos.slice(1).map((url) => (
              <div key={url} className="aspect-video overflow-hidden rounded-xl bg-black">
                <VideoPlayer url={url} title={headline} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Corroboration: the same story from other outlets */}
      {summary && summary.related.length > 0 && (
        <section className="mt-8" aria-label={tn.alsoReported}>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tn.alsoReported}</h3>
          <ul className="mt-2 space-y-1.5">
            {summary.related.map((other) => (
              <li key={other.url}>
                <button
                  type="button"
                  onClick={() => onRead(other)}
                  className="group flex w-full items-baseline gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-raised"
                >
                  <span className="shrink-0 font-semibold text-foreground/80">{other.source}</span>
                  <span className={cn("min-w-0 truncate text-muted-foreground group-hover:text-amber-700 dark:group-hover:text-gold", other.language === "km" && "font-khmer")}>
                    {cleanHeadline(other.title, other.source)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <RelatedNews
        stories={related.filter((other) => !summary?.related.some((r) => r.url === other.url)).slice(0, 4)}
        onRead={onRead}
        onViewAll={onViewAll}
      />
    </div>
  );
}

/** More stories to read, as cards: 4 a row on large screens, 3, 2, then 1 on phones. */
function RelatedNews({ stories, onRead, onViewAll }: { stories: Story[]; onRead: (story: Story) => void; onViewAll: () => void }) {
  const { t, locale } = useTranslation();
  const tn = t.newsPanel;
  if (stories.length === 0) return null;
  return (
    <section aria-labelledby="related-news-title" className="mt-10 border-t border-line pt-8">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="related-news-title" className="flex items-center gap-2 font-heading text-lg font-semibold text-foreground">
          <Newspaper className="h-5 w-5 text-orange-600 dark:text-orange-400" aria-hidden="true" />
          {tn.relatedNews}
        </h2>
        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-orange-700 transition-colors hover:bg-orange-600/10 dark:text-orange-400"
        >
          {tn.viewAll}
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {stories.map((other, i) => (
          // Three a row in between: the fourth card would sit alone on a second row.
          <li key={other.url} className={cn(i === 3 && "lg:max-xl:hidden")}>
            <button
              type="button"
              onClick={() => onRead(other)}
              className="group flex h-full w-full flex-col overflow-hidden rounded-xl bg-surface text-left ring-1 ring-line transition-all hover:-translate-y-0.5 hover:shadow-md hover:ring-gold/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold motion-reduce:hover:translate-y-0"
            >
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-raised">
                <StoryImage
                  key={other.image_url}
                  story={other}
                  index={i}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
                />
              </div>
              <div className="flex flex-1 flex-col gap-2 p-3.5">
                <div><CategoryBadge sector={other.sector} region={other.region} plain /></div>
                <h3 className={cn(
                  "line-clamp-2 text-sm font-semibold text-foreground transition-colors group-hover:text-amber-700 dark:group-hover:text-gold",
                  other.language === "km" ? "font-khmer leading-relaxed" : "leading-snug",
                )}>
                  {cleanHeadline(other.title, other.source)}
                </h3>
                {other.excerpt && (
                  <p className={cn("line-clamp-2 text-xs text-muted-foreground", isKhmerText(other.excerpt) ? "font-khmer leading-relaxed" : "leading-snug")}>
                    {other.excerpt}
                  </p>
                )}
                <p className="mt-auto flex flex-wrap items-center gap-x-1.5 pt-1 text-[11px] text-muted-foreground">
                  <span className="font-medium text-foreground/70">{other.source}</span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={other.published_at}>{formatDate(other.published_at, locale)}</time>
                </p>
              </div>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ═══════════════════════ Main Panel ═══════════════════════ */

export default function NewsPanel({ sidebarCollapsed = false }: { sidebarCollapsed?: boolean }) {
  const dispatch = useDispatch();
  const open = useSelector((state: RootState) => state.agent.open);
  const { t, locale } = useTranslation();
  const tn = t.newsPanel;

  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [category, setCategory] = useState("all");
  const [language, setLanguage] = useState<LanguageFilter>("all");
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
      if (!response.ok) throw new Error(data.detail || tn.loadFailed);
      if (request === requestRef.current) setBriefing(data);
    } catch (cause) {
      if (request === requestRef.current) setError((cause instanceof Error && cause.message) || tn.loadFailed);
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [selectedDate, tn.loadFailed]);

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

  const hasBothLanguages = useMemo(() => {
    const languages = new Set((briefing?.stories ?? []).map(s => s.language || "en"));
    return languages.has("km") && languages.has("en");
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
        if (language !== "all" && (s.language || "en") !== language) return false;
        if (selectedDate && dateKey(s.published_at) !== selectedDate) return false;
        if (query.trim()) {
          const q = query.trim().toLowerCase();
          if (!`${s.title} ${s.source} ${s.sector ?? ""}`.toLowerCase().includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at));
  }, [briefing, category, language, query, selectedDate]);

  // Feature the newest story with a summary, preferring one with its own photo; the rest stay
  // in time order.
  const featured =
    filtered.find(s => s.readable !== false && ownPhoto(s)) ?? filtered.find(s => s.readable !== false) ?? filtered[0] ?? null;
  const latest = filtered.filter(s => s !== featured);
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

  // Send the story to chat with its article-based summary, so the AI has more than a headline.
  const handleAttach = useCallback(async (story: Story) => {
    dispatch(setPanelOpen(false));
    navigate({ name: "chat" });
    let summary = "";
    if (story.id) {
      const toastId = toast.loading(tn.preparing);
      try {
        summary = (await fetchSummary(story.id, locale)).summary;
      } catch {
        /* the headline and link still give the AI something to go on */
      }
      toast.dismiss(toastId);
    }
    const template = tn.askPrompt.split("\n").filter(line => summary || !line.includes("{summary}")).join("\n");
    const prompt = fill(template, {
      title: cleanHeadline(story.title, story.source),
      source: story.source,
      date: formatDate(story.published_at, locale),
      summary,
      url: story.url,
    });
    window.dispatchEvent(new CustomEvent("cambo-ask", { detail: { prompt } }));
  }, [dispatch, locale, tn.askPrompt, tn.preparing]);

  const handleRead = useCallback((story: Story) => setSelectedArticle(story), []);
  const handleBack = useCallback(() => setSelectedArticle(null), []);

  // Stories to read next: same category first, then same region; ones with their own photo
  // first within those, newest first; never the open story itself.
  const relatedStories = useMemo(() => {
    if (!selectedArticle) return [];
    const openHeadline = cleanHeadline(selectedArticle.title, selectedArticle.source);
    const rank = (s: Story) =>
      (s.sector === selectedArticle.sector ? 0 : s.region === selectedArticle.region ? 2 : 4) + (ownPhoto(s) ? 0 : 1);
    return (briefing?.stories ?? [])
      .filter((s) => s.url !== selectedArticle.url && cleanHeadline(s.title, s.source) !== openHeadline)
      .sort((a, b) => rank(a) - rank(b) || Date.parse(b.published_at) - Date.parse(a.published_at))
      .slice(0, 8); // the story's page shows 4, leaving out ones it lists under "Also reported by"
  }, [briefing, selectedArticle]);

  // "View all": back to the list, showing the open story's category.
  const handleViewAll = useCallback(() => {
    if (selectedArticle) {
      const sector = selectedArticle.sector || "general";
      setCategory(categories.includes(sector) ? sector : "all");
      setPage(0);
    }
    setSelectedArticle(null);
  }, [selectedArticle, categories]);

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
              {/* This panel covers the Topbar, so it carries its own way back to the sidebar. */}
              <SidebarToggle />
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold/15 text-amber-700 dark:text-gold">
                <Newspaper className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h1 className="font-heading text-lg font-bold leading-none text-foreground truncate">{tn.title}</h1>
                <p className="mt-0.5 text-[11px] text-muted-foreground truncate">{tn.subtitle}</p>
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
                  aria-label={searchExpanded ? tn.closeSearch : tn.openSearch}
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
                  placeholder={tn.searchPlaceholder}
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
                aria-label={tn.refresh}
                title={tn.refresh}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-surface text-muted-foreground transition-colors hover:border-gold/50 hover:text-amber-700 dark:hover:text-gold disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={cn("h-4 w-4", loading && "animate-spin text-amber-700 dark:text-gold")} />
              </button>
            </div>
          </div>

          {/* ── Headline language (Khmer press / English) ── */}
          {hasBothLanguages && !selectedArticle && (
            <div className="mt-4 inline-flex rounded-lg border border-line bg-surface/60 p-0.5" role="group" aria-label={tn.languageLabel}>
              {(["all", "km", "en"] as const).map(value => (
                <button
                  key={value}
                  type="button"
                  onClick={() => { setLanguage(value); setPage(0); }}
                  aria-pressed={language === value}
                  className={cn(
                    "rounded-md px-3 py-1 text-xs font-medium transition-all",
                    value === "km" && "font-khmer",
                    language === value ? "bg-gold text-black shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {value === "all" ? tn.langAll : value === "km" ? tn.langKhmer : tn.langEnglish}
                </button>
              ))}
            </div>
          )}

          {/* ── Category Filters (they filter the list, so not on a story's page) ── */}
          {!selectedArticle && (
          <div
            className={cn("flex gap-1.5 overflow-x-auto pb-1 scrollbar-none", hasBothLanguages ? "mt-2" : "mt-4")}
            role="group"
            aria-label={tn.categoriesLabel}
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
                {cat === "all" ? tn.allNews : tn.categories[cat] ?? cat}
              </button>
            ))}
          </div>
          )}

          {/* ── Active date filter chip ── */}
          {selectedDate && !selectedArticle && (
            <div className="mt-3 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-gold">
                <CalendarDays className="h-3.5 w-3.5" />
                {new Date(selectedDate + "T00:00:00").toLocaleDateString(LOCALE_TAGS[locale], { weekday: "short", month: "short", day: "numeric" })}
                <button
                  type="button"
                  onClick={() => handleSelectDate("")}
                  aria-label={tn.clearDate}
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
              <span className="text-sm">{tn.loading}</span>
            </div>
          )}
          {!loading && filtered.length === 0 && !error && !selectedArticle && (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Newspaper className="h-8 w-8 text-muted-foreground/50" />
              <p className="mt-3 text-sm text-muted-foreground">{tn.empty}</p>
            </div>
          )}

          {/* ── Article Detail View ── */}
          {selectedArticle && (
            <div className="mt-5">
              <ArticleDetail
                story={selectedArticle}
                saved={saved.includes(selectedArticle.url)}
                related={relatedStories}
                onViewAll={handleViewAll}
                onBookmark={toggleSaved}
                onAttach={handleAttach}
                onRead={handleRead}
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
                    <h2 className="font-heading text-base font-semibold text-foreground">{tn.latest}</h2>
                    {pages > 1 && (
                      <span className="text-[10px] text-muted-foreground">{fill(tn.page, { page: currentPage + 1, pages })}</span>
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
                    <p className="py-8 text-center text-sm text-muted-foreground">{tn.moreSoon}</p>
                  )}

                  {pages > 1 && (
                    <nav className="mt-4 flex items-center justify-center gap-1.5" aria-label={tn.latest}>
                      <button
                        type="button"
                        disabled={currentPage === 0}
                        onClick={() => setPage(p => Math.max(0, p - 1))}
                        aria-label={tn.prevPage}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-line-strong bg-surface text-muted-foreground transition-all hover:border-gold/40 hover:text-amber-700 dark:hover:text-gold disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      {Array.from({ length: pages }, (_, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setPage(i)}
                          aria-label={fill(tn.pageN, { n: i + 1 })}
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
                        aria-label={tn.nextPage}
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
                    {tn.filterByDate}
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
                      <h2 className="font-heading text-base font-semibold text-foreground">{tn.trending}</h2>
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
                            <p className={cn(
                              "line-clamp-2 text-xs font-medium leading-snug text-foreground group-hover:text-amber-700 dark:group-hover:text-gold",
                              story.language === "km" && "font-khmer leading-relaxed",
                            )}>
                              {cleanHeadline(story.title, story.source)}
                            </p>
                            <p className="mt-1 text-[10px] text-muted-foreground">
                              {story.source} · {formatRelative(story.published_at, locale, tn.justNow)}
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
          {briefing && !selectedArticle && (
            <p className="mt-8 text-center text-[10px] text-muted-foreground">
              {fill(tn.updated, { time: new Date(briefing.fetched_at).toLocaleString(LOCALE_TAGS[locale]) })}
            </p>
          )}
        </div>
      </main>
    </div>
  );
}