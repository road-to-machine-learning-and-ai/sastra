/**
 * The Learning home (#/learn): pick up where you left off, find a course or a lesson, and follow
 * your progress and weekly goal. Progress lives in this browser (progress.ts).
 */
import { useCallback, useDeferredValue, useMemo, useState, type ComponentType, type ReactNode } from "react";
import {
  Activity, ArrowRight, Atom, Blocks, BookmarkCheck, BookOpen, Brain, Briefcase, Building2, Calculator, ChartColumn, CircleCheck,
  CirclePlay, Clock, CodeXml, Cpu, Dna, Flag, FlaskConical, Globe, GraduationCap, Landmark, Languages, LayoutGrid, List, Loader2,
  Megaphone, Network, Palette, Plane, Play, Rocket, Scale, School, Search, ShieldCheck, Sigma, Smartphone, Sparkles, Sprout,
  Stethoscope, Target, TrendingUp, Users, X, Zap,
} from "lucide-react";
import heroImage from "../../assets/background/angkor-wat-sanctuary.webp";
import { cn } from "../../lib/utils";
import { fmt, navigate } from "../../lib/route";
import { useTranslation } from "../../i18n/useTranslation";
import { SidebarToggle } from "../../components/SidebarToggle";
import { useGetMajorQuery, useListMajorsQuery, useListTopicsQuery, type LessonLanguage, type Major, type RoadmapNode } from "./learningApi";
import { continueLesson, isLesson, label, lessonsAfter, pathTo } from "./roadmap";
import { lessonsThisWeek, readDone, readGoal, readRecent, saveGoal } from "./progress";

const ICONS: Record<string, ComponentType<{ className?: string }>> = {
  cpu: Cpu, briefcase: Briefcase, calculator: Calculator, scale: Scale, stethoscope: Stethoscope, building: Building2,
  languages: Languages, book: BookOpen, sprout: Sprout, plane: Plane,
  brain: Brain, code: CodeXml, shield: ShieldCheck, zap: Zap, sigma: Sigma, atom: Atom, flask: FlaskConical, dna: Dna,
  "trending-up": TrendingUp, users: Users, landmark: Landmark, school: School, palette: Palette, megaphone: Megaphone,
  rocket: Rocket, globe: Globe, blocks: Blocks, activity: Activity, smartphone: Smartphone,
};

type Strings = ReturnType<typeof useTranslation>["t"]["learning"];
type Category = keyof Strings["categories"];
const CATEGORIES: Category[] = ["technology", "business", "languages", "science", "engineering", "social", "health", "arts", "agriculture"];
type Sort = "recommended" | "name" | "progress";
type ViewMode = "grid" | "list";
const VIEW_KEY = "sastra_learning_view";
const GOALS = [3, 5, 10, 20];

const lessonLanguage = (locale: string): LessonLanguage => (["km", "en", "fr", "zh"].includes(locale) ? (locale as LessonLanguage) : "en");
const percent = (done: number, total: number) => (total ? Math.round((done / total) * 100) : 0);

function readView(): ViewMode {
  try {
    return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

function saveView(view: ViewMode) {
  try {
    localStorage.setItem(VIEW_KEY, view);
  } catch {
    /* storage unavailable: the choice lasts for this visit */
  }
}

interface MajorProgress {
  done: Set<string>;
  count: number;
  /** When a topic of this major was last opened (0: never). */
  at: number;
  lastTopic?: string;
}

export function MajorsHome() {
  const { t: all, locale } = useTranslation();
  const t = all.learning;
  const km = locale === "km";
  const language = lessonLanguage(locale);
  const { data: majors, isLoading, isError } = useListMajorsQuery();

  const [query, setQuery] = useState("");
  const q = useDeferredValue(query.trim().toLocaleLowerCase());
  const searching = q.length >= 2;
  const [category, setCategory] = useState<Category | "all">("all");
  const [sort, setSort] = useState<Sort>("recommended");
  const [view, setView] = useState<ViewMode>(readView);

  // Read once: this page mounts afresh each time it's opened.
  const progress = useMemo(() => {
    const recent = readRecent();
    const out = new Map<string, MajorProgress>();
    for (const m of majors ?? []) {
      if (!m.available) continue;
      const done = readDone(m.id);
      out.set(m.id, { done, count: Math.min(done.size, m.lessons), at: recent[m.id]?.at ?? 0, lastTopic: recent[m.id]?.topic });
    }
    return out;
  }, [majors]);
  const started = useCallback((m: Major) => {
    const p = progress.get(m.id);
    return !!p && (p.count > 0 || p.at > 0);
  }, [progress]);

  const inProgress = useMemo(
    () => (majors ?? []).filter(started).sort((a, b) => progress.get(b.id)!.at - progress.get(a.id)!.at || progress.get(b.id)!.count - progress.get(a.id)!.count),
    [majors, progress, started],
  );
  const hero = inProgress[0] ?? (majors ?? []).find((m) => m.available);
  const heroStarted = !!inProgress[0];
  const heroProgress = hero ? progress.get(hero.id) : undefined;
  const heroDetail = useGetMajorQuery({ id: hero?.id ?? "", language }, { skip: !hero || !heroStarted });
  const tree = heroStarted ? heroDetail.data?.tree : undefined;
  const next = useMemo(
    () => (tree && heroProgress ? continueLesson(tree, heroProgress.lastTopic, heroProgress.done) : null),
    [tree, heroProgress],
  );

  const stats = useMemo(() => {
    const done = inProgress.reduce((n, m) => n + progress.get(m.id)!.count, 0);
    const total = inProgress.reduce((n, m) => n + m.lessons, 0);
    return { courses: inProgress.length, done, left: total - done, pct: percent(done, total) };
  }, [inProgress, progress]);

  const recommendations = useMemo((): Recommendation[] => {
    if (hero && heroProgress && tree && next) {
      const ready = new Set(heroDetail.data?.ready ?? []);
      const lessons = lessonsAfter(tree, next.id, heroProgress.done, 3);
      if (lessons.length) {
        return lessons.map((l) => {
          const area = pathTo(tree, l.id)[1];
          return {
          key: l.id,
          title: label(l, locale),
          meta: area ? label(area, locale) : km ? hero.km : hero.en,
          icon: ICONS[hero.icon] ?? BookOpen,
          ready: ready.has(l.id),
          open: () => navigate({ name: "learn", major: hero.id, topic: l.id }),
          };
        });
      }
    }
    return (majors ?? [])
      .filter((m) => m.available && m.id !== hero?.id && !started(m))
      .slice(0, 3)
      .map((m) => ({
        key: m.id,
        title: km ? m.km : m.en,
        meta: fmt(t.lessonsCount, { n: m.lessons }),
        icon: ICONS[m.icon] ?? BookOpen,
        open: () => navigate({ name: "learn", major: m.id }),
      }));
  }, [hero, heroProgress, tree, next, heroDetail.data, majors, km, locale, t.lessonsCount, started]);

  // Search: courses by name and description, lessons and topics by title (every roadmap, loaded on first search).
  const topics = useListTopicsQuery(language, { skip: !searching });
  const topicHits = useMemo(
    () => (searching && topics.data ? topics.data.filter((e) => e.node.en.toLocaleLowerCase().includes(q) || e.node.km.toLocaleLowerCase().includes(q)).slice(0, 8) : []),
    [searching, topics.data, q],
  );

  const categories = useMemo(
    () => CATEGORIES.map((c) => ({ id: c, count: (majors ?? []).filter((m) => m.category === c).length })).filter((c) => c.count > 0),
    [majors],
  );

  const courses = useMemo(() => {
    const rank = (m: Major) => (started(m) ? 0 : m.available ? 1 : 2);
    const name = (m: Major) => (km ? m.km : m.en);
    const pct = (m: Major) => percent(progress.get(m.id)?.count ?? 0, m.lessons);
    let list = (majors ?? []).filter((m) => category === "all" || m.category === category);
    if (searching) list = list.filter((m) => [m.en, m.km, m.desc_en, m.desc_km].some((s) => s.toLocaleLowerCase().includes(q)));
    const sorted = [...list];
    if (sort === "name") sorted.sort((a, b) => name(a).localeCompare(name(b), locale));
    else if (sort === "progress") sorted.sort((a, b) => pct(b) - pct(a) || rank(a) - rank(b));
    else sorted.sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? progress.get(b.id)!.at - progress.get(a.id)!.at : 0));
    return sorted;
  }, [majors, category, searching, q, sort, km, locale, progress, started]);

  const changeView = (v: ViewMode) => {
    setView(v);
    saveView(v);
  };

  return (
    <div className="h-full min-h-0 overflow-y-auto scrollbar-thin">
      <div className="mx-auto w-full max-w-[1440px] px-4 pb-10 sm:px-6 lg:px-8">
        <header className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center gap-3 bg-basalt/95 px-4 py-4 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <SidebarToggle />
          <GraduationCap className="h-7 w-7 shrink-0 text-amber-700 dark:text-gold" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h1 className="font-khmer text-2xl font-bold tracking-tight text-stone-900 dark:text-[#F5F3EA]">{t.title}</h1>
            <p className="font-khmer text-sm text-stone-600 dark:text-stone-400">{t.subtitle}</p>
          </div>
          <div role="search" className="relative w-full md:w-96">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setQuery("")}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-10 font-khmer text-sm text-stone-900 shadow-sm placeholder:text-stone-500 focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/30 dark:text-stone-100 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={t.clearSearch}
                title={t.clearSearch}
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-stone-500 hover:bg-raised hover:text-stone-800 dark:hover:text-stone-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </header>

        {isLoading ? (
          <div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-gold" /></div>
        ) : isError ? (
          <p className="py-16 text-center font-khmer text-sm text-rose-700 dark:text-rose-300">{t.loadFailed}</p>
        ) : (
          <div className="grid gap-6 pt-2 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="min-w-0 space-y-6">
              {searching ? (
                <TopicResults t={t} locale={locale} query={query.trim()} loading={topics.isFetching && !topics.data} hits={topicHits} />
              ) : (
                hero && (
                  <Hero
                    t={t}
                    major={hero}
                    km={km}
                    locale={locale}
                    started={heroStarted}
                    done={heroProgress?.count ?? 0}
                    next={next}
                    finished={heroStarted && !!tree && !next}
                  />
                )
              )}

              <section aria-labelledby="learning-paths" className="space-y-4">
                {categories.length > 0 && (
                  <div className="-mx-1 flex gap-2 overflow-x-auto px-1 py-0.5 pr-8 [mask-image:linear-gradient(to_right,black_calc(100%-3rem),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {[{ id: "all" as const, name: t.allCourses, count: majors?.length ?? 0 }, ...categories.map((c) => ({ ...c, name: t.categories[c.id] }))].map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={category === c.id}
                        onClick={() => setCategory(c.id)}
                        className={cn(
                          "shrink-0 rounded-full border px-4 py-1.5 font-khmer text-sm transition-colors cursor-pointer",
                          category === c.id
                            ? "border-gold bg-gold-light/70 font-semibold text-stone-900 dark:bg-gold dark:text-stone-950"
                            : "border-line bg-surface text-stone-700 hover:border-gold/60 hover:text-stone-900 dark:text-stone-300 dark:hover:text-stone-100",
                        )}
                      >
                        {c.name}
                        <span className="ml-1.5 text-xs tabular-nums opacity-60">{c.count}</span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <h2 id="learning-paths" className="mr-auto font-khmer text-xl font-bold text-stone-900 dark:text-[#F5F3EA]">
                    {searching ? t.searchResults : t.allPaths}
                    <span className="ml-2 text-sm font-normal tabular-nums text-stone-500">{courses.length}</span>
                  </h2>
                  <label className="flex items-center gap-2 font-khmer text-sm text-stone-600 dark:text-stone-400">
                    {t.sortLabel}
                    <select
                      value={sort}
                      onChange={(e) => setSort(e.target.value as Sort)}
                      className="h-9 rounded-lg border border-line bg-surface px-2.5 font-khmer text-sm font-medium text-stone-900 focus:border-gold focus:outline-none dark:text-stone-100 cursor-pointer"
                    >
                      <option value="recommended">{t.sortRecommended}</option>
                      <option value="name">{t.sortName}</option>
                      <option value="progress">{t.sortProgress}</option>
                    </select>
                  </label>
                  <div className="flex rounded-lg border border-line bg-surface p-0.5">
                    {([["grid", LayoutGrid, t.gridView], ["list", List, t.listView]] as const).map(([v, Icon, name]) => (
                      <button
                        key={v}
                        type="button"
                        aria-pressed={view === v}
                        aria-label={name}
                        title={name}
                        onClick={() => changeView(v)}
                        className={cn(
                          "flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer",
                          view === v ? "bg-gold-light/70 text-stone-900 dark:bg-gold dark:text-stone-950" : "text-stone-500 hover:bg-raised hover:text-stone-800 dark:hover:text-stone-200",
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </button>
                    ))}
                  </div>
                </div>

                {courses.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-line px-4 py-10 text-center font-khmer text-sm text-stone-500">
                    {searching ? fmt(t.noResults, { q: query.trim() }) : t.noCourses}
                  </p>
                ) : (
                  <ul className={view === "grid" ? "grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-4" : "flex flex-col gap-2.5"}>
                    {courses.map((m) => (
                      <MajorCard key={m.id} m={m} km={km} t={t} view={view} done={progress.get(m.id)?.count ?? 0} started={started(m)} />
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <aside className="space-y-4">
              <MyLearning t={t} {...stats} />
              {recommendations.length > 0 && <Recommended t={t} items={recommendations} />}
              <LearningGoal t={t} />
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

function Bar({ pct, className, track = "bg-raised" }: { pct: number; className?: string; track?: string }) {
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full", track, className)} aria-hidden="true">
      <div className="h-full rounded-full bg-gold transition-[width] duration-500" style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  );
}

function Hero({ t, major, km, locale, started, done, next, finished }: {
  t: Strings;
  major: Major;
  km: boolean;
  locale: string;
  started: boolean;
  done: number;
  next: RoadmapNode | null;
  finished: boolean;
}) {
  const pct = percent(done, major.lessons);
  const go = () => navigate(started && next ? { name: "learn", major: major.id, topic: next.id } : { name: "learn", major: major.id });
  return (
    <section aria-labelledby="learning-hero" className="relative overflow-hidden rounded-3xl bg-stone-950 text-white shadow-lg">
      <img src={heroImage} alt="" className="absolute inset-0 h-full w-full object-cover object-[right_22%]" />
      {/* Dark behind the text, clear over the temple. */}
      <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/55 via-45% to-black/10 md:to-transparent" aria-hidden="true" />
      <div className="relative flex min-h-[240px] flex-col justify-center gap-3 p-6 sm:p-8 md:max-w-[65%]">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-gold-light px-3 py-1 font-khmer text-xs font-semibold text-stone-900">
          <CirclePlay className="h-3.5 w-3.5" aria-hidden="true" />
          {started ? t.continueBadge : t.startBadge}
        </span>
        <h2 id="learning-hero" className="font-khmer text-3xl font-bold leading-tight drop-shadow sm:text-4xl">{km ? major.km : major.en}</h2>
        <p className="line-clamp-2 font-khmer text-sm leading-relaxed text-white/85">{km ? major.desc_km : major.desc_en}</p>
        {started && (next || finished) && (
          <p className="flex min-w-0 items-center gap-1.5 font-khmer text-xs text-gold-light">
            {next ? <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <CircleCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            <span className="truncate">{next ? fmt(t.upNext, { name: label(next, locale) }) : t.courseDone}</span>
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4 pt-1">
          <div className="w-full max-w-xs space-y-1.5 sm:w-64">
            <Bar pct={pct} track="bg-white/25" className="h-2" />
            <p className="font-khmer text-xs text-white/85">{fmt(t.progressPct, { done, total: major.lessons, pct })}</p>
          </div>
          <button
            type="button"
            onClick={go}
            className="inline-flex items-center gap-2 rounded-full bg-gold-light px-5 py-2.5 font-khmer text-sm font-semibold text-stone-900 shadow-md transition-colors hover:bg-gold cursor-pointer"
          >
            {started ? (finished ? t.reviewCta : t.continueCta) : t.start}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}

function TopicResults({ t, locale, query, loading, hits }: {
  t: Strings;
  locale: string;
  query: string;
  loading: boolean;
  hits: { major: Major; node: RoadmapNode; path: RoadmapNode[]; ready: boolean }[];
}) {
  return (
    <section aria-labelledby="topic-results" className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
      <h2 id="topic-results" className="mb-2 px-2 font-khmer text-base font-semibold text-stone-900 dark:text-[#F5F3EA]">{t.topicResults}</h2>
      {loading ? (
        <p className="flex items-center gap-2 px-2 py-3 font-khmer text-sm text-stone-500"><Loader2 className="h-4 w-4 animate-spin" />{t.searching}</p>
      ) : hits.length === 0 ? (
        <p className="px-2 py-3 font-khmer text-sm text-stone-500">{fmt(t.noResults, { q: query })}</p>
      ) : (
        <ul>
          {hits.map((e) => {
            const Icon = isLesson(e.node) ? BookOpen : Network;
            return (
              <li key={`${e.major.id}/${e.node.id}`}>
                <button
                  type="button"
                  onClick={() => navigate({ name: "learn", major: e.major.id, topic: e.node.id })}
                  className="group flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-raised cursor-pointer"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gold/15 text-amber-700 dark:text-gold"><Icon className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-khmer text-sm font-medium text-stone-900 dark:text-stone-100">{label(e.node, locale)}</span>
                    <span className="block truncate font-khmer text-xs text-stone-500">{e.path.slice(0, -1).map((n) => label(n, locale)).join(" › ")}</span>
                  </span>
                  {e.ready && <ReadyBadge t={t} />}
                  <ArrowRight className="h-4 w-4 shrink-0 text-stone-400 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-700 dark:group-hover:text-gold" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function MajorCard({ m, km, t, view, done, started }: { m: Major; km: boolean; t: Strings; view: ViewMode; done: number; started: boolean }) {
  const Icon = ICONS[m.icon] ?? BookOpen;
  const pct = percent(done, m.lessons);
  const open = () => m.available && navigate({ name: "learn", major: m.id });
  const list = view === "list";
  const tile = (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl",
        list ? "h-10 w-10" : "h-12 w-12",
        m.available ? "bg-gold/15 text-amber-700 dark:text-gold" : "bg-raised text-stone-500 dark:text-stone-400",
      )}
    >
      <Icon className={list ? "h-5 w-5" : "h-6 w-6"} />
    </span>
  );
  const status = m.available ? (
    <div className={cn("flex items-center gap-3", list && "w-36 shrink-0 sm:w-56")}>
      <div className="min-w-0 flex-1 space-y-1.5">
        <Bar pct={pct} />
        <p className="font-khmer text-xs text-stone-600 dark:text-stone-400">{fmt(t.progressPct, { done, total: m.lessons, pct })}</p>
      </div>
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold/20 text-amber-800 transition-colors group-hover:bg-gold group-hover:text-stone-950 dark:text-gold"
      >
        <Play className="h-3.5 w-3.5 fill-current" />
      </span>
    </div>
  ) : (
    <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-raised px-3 py-1 font-khmer text-xs font-medium text-stone-600 dark:text-stone-400">
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      {t.comingSoon}
    </span>
  );
  const name = <p className="font-khmer text-[15px] font-semibold leading-snug text-stone-900 dark:text-[#F5F3EA]">{km ? m.km : m.en}</p>;
  const other = <p className="truncate font-khmer text-xs text-stone-500 dark:text-stone-400">{km ? m.en : m.km}</p>;
  const desc = km ? m.desc_km : m.desc_en;
  return (
    <li className={list ? undefined : "h-full"}>
      <button
        type="button"
        onClick={open}
        disabled={!m.available}
        className={cn(
          "group w-full border text-left transition-all",
          list ? "flex items-center gap-4 rounded-xl px-4 py-3" : "flex h-full flex-col gap-3 rounded-2xl p-4",
          m.available ? "bg-surface shadow-sm hover:border-gold hover:shadow-md cursor-pointer" : "border-line bg-surface/60 opacity-75 cursor-not-allowed",
          m.available && !list && "hover:-translate-y-0.5 hover:shadow-lg",
          started ? "border-gold bg-gold/[0.05] ring-1 ring-gold/25" : "border-line",
        )}
      >
        {list ? (
          <>
            {tile}
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-baseline gap-2">{name}<span className="hidden min-w-0 sm:block">{other}</span></div>
              <p className="hidden truncate font-khmer text-xs text-stone-600 dark:text-stone-400 md:block">{desc}</p>
            </div>
            {status}
          </>
        ) : (
          <>
            <div className="flex items-center gap-3">
              {tile}
              <div className="min-w-0">{name}{other}</div>
            </div>
            <div className="flex-1"><p className="line-clamp-2 font-khmer text-[13px] leading-relaxed text-stone-600 dark:text-stone-400">{desc}</p></div>
            {status}
          </>
        )}
      </button>
    </li>
  );
}

function Panel({ icon: Icon, title, children }: { icon: ComponentType<{ className?: string }>; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <h2 className="mb-4 flex items-center gap-2.5 font-khmer text-lg font-bold text-stone-900 dark:text-[#F5F3EA]">
        <Icon className="h-5 w-5 shrink-0 text-amber-700 dark:text-gold" aria-hidden="true" />
        {title}
      </h2>
      {children}
    </section>
  );
}

function MyLearning({ t, courses, done, left, pct }: { t: Strings; courses: number; done: number; left: number; pct: number }) {
  const rows = [
    { icon: GraduationCap, name: t.coursesStarted, value: courses },
    { icon: BookmarkCheck, name: t.lessonsDone, value: done },
    { icon: Clock, name: t.lessonsLeft, value: left },
  ];
  return (
    <Panel icon={ChartColumn} title={t.myLearning}>
      <div className="flex items-center gap-3">
        <dl className="min-w-0 flex-1 space-y-3">
          {rows.map(({ icon: Icon, name, value }) => (
            <div key={name} className="flex items-center gap-2.5">
              <Icon className="h-4 w-4 shrink-0 text-amber-700 dark:text-gold" aria-hidden="true" />
              <dt className="min-w-0 flex-1 font-khmer text-[13px] leading-snug text-stone-600 dark:text-stone-400">{name}</dt>
              <dd className="font-semibold tabular-nums text-stone-900 dark:text-stone-100">{value}</dd>
            </div>
          ))}
        </dl>
        <Ring pct={pct} name={t.overallProgress} />
      </div>
      {courses === 0 && <p className="mt-4 font-khmer text-xs leading-relaxed text-stone-500">{t.myLearningEmpty}</p>}
    </Panel>
  );
}

function Ring({ pct, name }: { pct: number; name: string }) {
  const r = 40;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-[88px] w-[88px] shrink-0" role="img" aria-label={`${name}: ${pct}%`}>
      <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="48" cy="48" r={r} fill="none" strokeWidth="7" className="stroke-raised" />
        <circle cx="48" cy="48" r={r} fill="none" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} className="stroke-gold transition-[stroke-dashoffset] duration-700" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
        <span className="text-xl font-bold tabular-nums text-stone-900 dark:text-stone-100">{pct}%</span>
        <span className="font-khmer text-[10px] text-stone-500">{name}</span>
      </div>
    </div>
  );
}

interface Recommendation {
  key: string;
  title: string;
  meta: string;
  icon: ComponentType<{ className?: string }>;
  ready?: boolean;
  open: () => void;
}

function ReadyBadge({ t }: { t: Strings }) {
  return (
    <span title={t.readyHint} className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-500/10 px-1.5 py-0.5 font-khmer text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
      <Zap className="h-3 w-3" aria-hidden="true" />
      {t.readyNow}
    </span>
  );
}

function Recommended({ t, items }: { t: Strings; items: Recommendation[] }) {
  return (
    <Panel icon={Sparkles} title={t.recommended}>
      <ul className="-mx-2 space-y-1">
        {items.map(({ key, title, meta, icon: Icon, ready, open }) => (
          <li key={key}>
            <button type="button" onClick={open} className="group flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-raised cursor-pointer">
              <span className="relative flex h-12 w-14 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-stone-700 to-stone-950 text-gold-light shadow-inner ring-1 ring-gold/25">
                <Icon className="h-5 w-5" />
                <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-gold text-stone-950 ring-2 ring-surface" aria-hidden="true">
                  <Play className="h-2.5 w-2.5 fill-current" />
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 font-khmer text-sm font-semibold leading-snug text-stone-900 group-hover:text-amber-800 dark:text-stone-100 dark:group-hover:text-gold">{title}</span>
                <span className="mt-0.5 flex min-w-0 items-center gap-1.5">
                  <span className="truncate font-khmer text-xs text-stone-500">{meta}</span>
                  {ready && <ReadyBadge t={t} />}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function LearningGoal({ t }: { t: Strings }) {
  const [goal, setGoal] = useState(readGoal);
  const [editing, setEditing] = useState(false);
  const week = useMemo(() => lessonsThisWeek(), []);
  const choose = (n: number | null) => {
    saveGoal(n);
    setGoal(n);
    setEditing(false);
  };
  return (
    <Panel icon={Target} title={t.goalTitle}>
      {editing ? (
        <div className="space-y-3">
          <p id="learning-goal-pick" className="font-khmer text-sm text-stone-600 dark:text-stone-400">{t.goalPick}</p>
          <div role="group" aria-labelledby="learning-goal-pick" className="grid grid-cols-4 gap-2">
            {GOALS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={goal === n}
                onClick={() => choose(n)}
                className={cn(
                  "h-10 rounded-lg border text-sm font-semibold tabular-nums transition-colors cursor-pointer",
                  goal === n ? "border-gold bg-gold-light/70 text-stone-900 dark:bg-gold dark:text-stone-950" : "border-line text-stone-700 hover:border-gold/60 dark:text-stone-300",
                )}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 font-khmer text-xs">
            {goal && (
              <button type="button" onClick={() => choose(null)} className="text-rose-700 hover:underline dark:text-rose-300 cursor-pointer">{t.removeGoal}</button>
            )}
            <button type="button" onClick={() => setEditing(false)} className="ml-auto text-stone-600 hover:underline dark:text-stone-400 cursor-pointer">{t.cancel}</button>
          </div>
        </div>
      ) : goal ? (
        <div className="space-y-2.5">
          <p className="font-khmer text-sm text-stone-800 dark:text-stone-200">{fmt(t.goalText, { n: goal })}</p>
          <Bar pct={(week / goal) * 100} className="h-2" />
          <div className="flex items-center gap-2">
            {week >= goal && (
              <span className="flex min-w-0 items-center gap-1 font-khmer text-xs text-emerald-700 dark:text-emerald-300">
                <CircleCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {t.goalReached}
              </span>
            )}
            <span className="ml-auto text-sm font-semibold tabular-nums text-stone-900 dark:text-stone-100">{week} / {goal}</span>
          </div>
        </div>
      ) : (
        <p className="font-khmer text-sm leading-relaxed text-stone-600 dark:text-stone-400">{t.goalEmpty}</p>
      )}
      {!editing && (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-gold/50 bg-gold/15 px-4 py-2.5 font-khmer text-sm font-semibold text-amber-800 transition-colors hover:bg-gold/25 dark:text-gold cursor-pointer"
        >
          <Flag className="h-4 w-4" aria-hidden="true" />
          {goal ? t.changeGoal : t.setGoal}
        </button>
      )}
    </Panel>
  );
}
