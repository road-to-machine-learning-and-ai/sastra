import { useCallback, useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { ExternalLink, Loader2, Newspaper, RefreshCw, X } from "lucide-react";
import { API_BASE, authHeaders } from "../../config/api";
import { setPanelOpen } from "../agent/agentSlice";
import type { RootState } from "../../store";

type Story = {
  title: string;
  url: string;
  source: string;
  published_at: string;
  region: "Cambodia" | "World";
};
type Briefing = { fetched_at: string; stories: Story[] };

export default function NewsPanel() {
  const dispatch = useDispatch();
  const open = useSelector((state: RootState) => state.agent.open);
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [region, setRegion] = useState<"Cambodia" | "World">("Cambodia");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_BASE}/api/news/briefing`, {
        headers: authHeaders(),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not load news.");
      setBriefing(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load news.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [open, refresh]);

  if (!open) return null;
  const stories = briefing?.stories.filter((story) => story.region === region) ?? [];

  return (
    <aside className="fixed bottom-0 right-0 top-14 z-40 flex w-full flex-col border-l border-slate-700 bg-[#111827] shadow-2xl sm:w-[min(92vw,38rem)]">
      <header className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="rounded-xl border border-gold/30 bg-gold/10 p-2 text-gold"><Newspaper className="h-4 w-4" /></div>
          <div>
            <h2 className="text-sm font-bold text-slate-100">Sastra News</h2>
            <p className="text-[11px] text-slate-400">Cambodia first · News from around the world</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => void refresh()} disabled={loading} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-gold disabled:opacity-50" title="Refresh news" aria-label="Refresh news">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button type="button" onClick={() => dispatch(setPanelOpen(false))} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white" aria-label="Close news panel">
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>
      <div className="border-b border-slate-800 px-4 py-3">
        <p className="text-xs text-slate-400">Fresh headlines across politics, business, technology, health, education, and more.</p>
        <div className="mt-3 flex gap-2">
          {(["Cambodia", "World"] as const).map((item) => (
            <button key={item} type="button" onClick={() => setRegion(item)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${region === item ? "border-gold/60 bg-gold/15 text-gold" : "border-slate-700 text-slate-400 hover:text-white"}`}>
              {item}
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {error && <div role="alert" className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</div>}
        {loading && !briefing && <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400"><Loader2 className="h-4 w-4 animate-spin" /> Loading today's news…</div>}
        {!loading && stories.length === 0 && !error && <p className="py-12 text-center text-sm text-slate-400">No recent stories are available for this section.</p>}
        <div className="space-y-3">
          {stories.map((story) => (
            <a key={story.url} href={story.url} target="_blank" rel="noopener noreferrer" className="block rounded-xl border border-slate-700/70 bg-slate-800/45 p-4 transition hover:border-gold/50 hover:bg-slate-800">
              <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="truncate font-semibold text-gold/90">{story.source}</span>
                <time dateTime={story.published_at} className="shrink-0">{new Date(story.published_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</time>
              </div>
              <div className="flex items-start gap-2">
                <h3 className="flex-1 text-sm font-semibold leading-5 text-slate-100">{story.title}</h3>
                <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
              </div>
            </a>
          ))}
        </div>
      </div>
      <footer className="border-t border-slate-800 px-4 py-2.5 text-[11px] text-slate-500">
        {briefing ? `Updated ${new Date(briefing.fetched_at).toLocaleString()}` : "Waiting for news sources"} · Refreshes every 15 minutes while open
      </footer>
    </aside>
  );
}
