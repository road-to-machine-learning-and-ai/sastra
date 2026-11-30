/**
 * A guided tour: it dims the screen, lights up one control at a time and explains it in a card
 * beside it. Controls are found by their `data-tour` name, so the tour follows the real layout;
 * a step whose control isn't on screen (a narrow window, a written document with no scan) is left
 * out. Keyboard: ← → move, Esc closes.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ComponentType, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "../../../lib/utils";
import { fmt } from "../../../lib/route";

export interface TourStep {
  id: string;
  /** `data-tour` name(s) of what to light up: the first one on screen wins. None: a card in the middle. */
  target?: string | string[];
  title: string;
  body: string;
  icon?: ComponentType<{ className?: string }>;
}

export interface TourLabels {
  next: string;
  back: string;
  skip: string;
  done: string;
  /** "{n} of {total}" */
  stepOf: string;
}

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Room around the lit control, the gap to the card, and the card's distance from the screen's edge. */
const PAD = 6;
const GAP = 14;
const EDGE = 12;
const DIM = "rgba(8, 10, 7, 0.62)";
/** A gold ring and glow around the lit control, over the dimmed rest of the screen. */
const SPOTLIGHT = `0 0 0 2px rgb(223, 182, 70), 0 0 22px 4px rgba(223, 182, 70, 0.4), 0 0 0 9999px ${DIM}`;

const names = (target: string | string[] | undefined) => (target === undefined ? [] : Array.isArray(target) ? target : [target]);

function onScreen(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
}

/** Every visible `[data-tour=name]` for the first name that has one. */
function findTargets(target: string | string[] | undefined, root: ParentNode = document): HTMLElement[] {
  for (const name of names(target)) {
    const found = [...root.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)].filter(onScreen);
    if (found.length) return found;
  }
  return [];
}

/** The box around all the elements, kept on screen. */
function around(els: HTMLElement[], vw: number, vh: number): Rect | null {
  if (!els.length) return null;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const el of els) {
    const r = el.getBoundingClientRect();
    left = Math.min(left, r.left);
    top = Math.min(top, r.top);
    right = Math.max(right, r.right);
    bottom = Math.max(bottom, r.bottom);
  }
  left = Math.max(left, PAD);
  top = Math.max(top, PAD);
  right = Math.min(right, vw - PAD);
  bottom = Math.min(bottom, vh - PAD);
  return right > left && bottom > top ? { left, top, width: right - left, height: bottom - top } : null;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));

type Side = "below" | "above" | "right" | "left" | "over" | "center";

/** Where the card goes: under the control if it fits, else above, beside, or over its bottom. */
function placeCard(spot: Rect | null, w: number, h: number, vw: number, vh: number): { left: number; top: number; side: Side } {
  if (!spot) return { left: (vw - w) / 2, top: (vh - h) / 2, side: "center" };
  const right = spot.left + spot.width;
  const bottom = spot.top + spot.height;
  const cx = spot.left + spot.width / 2;
  const cy = spot.top + spot.height / 2;
  const x = clamp(cx - w / 2, EDGE, vw - w - EDGE);
  const y = clamp(cy - h / 2, EDGE, vh - h - EDGE);
  if (bottom + GAP + h <= vh - EDGE) return { left: x, top: bottom + GAP, side: "below" };
  if (spot.top - GAP - h >= EDGE) return { left: x, top: spot.top - GAP - h, side: "above" };
  if (right + GAP + w <= vw - EDGE) return { left: right + GAP, top: y, side: "right" };
  if (spot.left - GAP - w >= EDGE) return { left: spot.left - GAP - w, top: y, side: "left" };
  return { left: x, top: clamp(bottom - h - 24, EDGE, vh - h - EDGE), side: "over" };
}

export function EditorTour({ steps, labels, onClose }: { steps: TourStep[]; labels: TourLabels; onClose: (finished: boolean) => void }) {
  // Which steps have something on screen, decided once the page around the tour is in place.
  const [ids, setIds] = useState<string[] | null>(null);
  const stepsRef = useRef(steps);
  useLayoutEffect(() => {
    setIds(stepsRef.current.filter((s) => !s.target || findTargets(s.target).length > 0).map((s) => s.id));
  }, []);

  const [index, setIndex] = useState(0);
  const step = ids ? steps.find((s) => s.id === ids[index]) : undefined;
  const total = ids?.length ?? 0;
  const last = index >= total - 1;
  const targetKey = names(step?.target).join("|");

  const [view, setView] = useState(() => ({ spot: null as Rect | null, vw: window.innerWidth, vh: window.innerHeight }));
  const measure = useCallback(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const spot = targetKey ? around(findTargets(targetKey.split("|")), vw, vh) : null;
    setView((v) => (v.vw === vw && v.vh === vh && JSON.stringify(v.spot) === JSON.stringify(spot) ? v : { spot, vw, vh }));
  }, [targetKey]);

  // Bring the control into view (a toolbar that scrolls sideways), then light it up.
  useLayoutEffect(() => {
    if (targetKey) findTargets(targetKey.split("|"))[0]?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    measure();
  }, [targetKey, measure]);

  useEffect(() => {
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    window.addEventListener("resize", later);
    window.addEventListener("scroll", later, true);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(later);
    observer?.observe(document.body);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", later);
      window.removeEventListener("scroll", later, true);
      observer?.disconnect();
    };
  }, [measure]);

  // The card's size, for placing it.
  const cardRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 360, h: 220 });
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (el) setSize((s) => (el.offsetWidth === s.w && el.offsetHeight === s.h ? s : { w: el.offsetWidth, h: el.offsetHeight }));
  }, [step?.title, step?.body, index, view.vw, view.vh]);

  const next = useCallback(() => (last ? onClose(true) : setIndex((i) => i + 1)), [last, onClose]);
  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  // Focus moves to the card on each step and goes back where it was when the tour ends.
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => before?.focus?.();
  }, []);
  useEffect(() => {
    nextRef.current?.focus();
  }, [index, ids]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose(false);
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") back();
      else if (e.key === "Tab") {
        // Keep Tab inside the card.
        const items = [...(cardRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])];
        if (!items.length) return;
        const at = items.indexOf(document.activeElement as HTMLElement);
        const to = e.shiftKey ? (at <= 0 ? items.length - 1 : at - 1) : at === items.length - 1 ? 0 : at + 1;
        items[to].focus();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [next, back, onClose]);

  const titleId = useId();
  const bodyId = useId();
  if (!ids || !step) return null;

  const { spot, vw, vh } = view;
  const lit = spot && { left: spot.left - PAD, top: spot.top - PAD, width: spot.width + 2 * PAD, height: spot.height + 2 * PAD };
  const at = placeCard(lit, size.w, size.h, vw, vh);
  const arrowX = lit ? clamp(lit.left + lit.width / 2 - at.left, 22, size.w - 22) : 0;
  const Icon = step.icon;

  // In full screen only the editor is shown, so the tour goes inside it.
  const host = (document.fullscreenElement as HTMLElement | null) ?? document.body;
  return createPortal(
    <div className="fixed inset-0 z-[90]" data-testid="editor-tour" onMouseDown={(e) => e.preventDefault()}>
      {lit ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-xl motion-safe:transition-all motion-safe:duration-300"
          style={{ ...lit, boxShadow: SPOTLIGHT }}
        />
      ) : (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0" style={{ backgroundColor: DIM }} />
      )}

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className="fixed w-[min(22.5rem,calc(100vw-1.5rem))] rounded-2xl border border-line-strong bg-surface p-4 shadow-2xl motion-safe:transition-[left,top] motion-safe:duration-300"
        style={{ left: at.left, top: at.top } as CSSProperties}
      >
        {(at.side === "below" || at.side === "above") && (
          <span
            aria-hidden="true"
            className={cn("absolute h-3 w-3 rotate-45 border-line-strong bg-surface", at.side === "below" ? "-top-[7px] border-l border-t" : "-bottom-[7px] border-b border-r")}
            style={{ left: arrowX - 6 }}
          />
        )}
        <div className="flex items-center gap-3">
          {Icon && (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold/15 text-amber-700 dark:text-gold">
              <Icon className="h-[18px] w-[18px]" />
            </span>
          )}
          <span className="min-w-0 flex-1 text-[11px] font-medium tabular-nums text-stone-500 dark:text-stone-400">{fmt(labels.stepOf, { n: index + 1, total })}</span>
          <button
            type="button"
            onClick={() => onClose(false)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-stone-500 hover:bg-raised hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 cursor-pointer"
            aria-label={labels.skip}
            title={labels.skip}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-raised" aria-hidden="true">
          <div className="h-full rounded-full bg-gold motion-safe:transition-[width] motion-safe:duration-300" style={{ width: `${((index + 1) / total) * 100}%` }} />
        </div>
        <div aria-live="polite">
          <h2 id={titleId} className="mt-3 font-khmer text-[15px] font-semibold leading-snug text-stone-900 dark:text-[#F5F3EA]">{step.title}</h2>
          <p id={bodyId} className="mt-1.5 font-khmer text-[13px] leading-relaxed text-stone-700 dark:text-stone-300">{step.body}</p>
        </div>
        <div className="mt-4 flex items-center gap-2">
          {!last && (
            <button type="button" onClick={() => onClose(false)} className="rounded-lg px-1 py-1.5 font-khmer text-xs text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 cursor-pointer">
              {labels.skip}
            </button>
          )}
          <span className="flex-1" />
          {index > 0 && (
            <button type="button" onClick={back} className="rounded-lg border border-line bg-surface px-3 py-1.5 font-khmer text-xs font-medium text-stone-800 hover:border-line-strong hover:bg-raised dark:text-stone-200 cursor-pointer">
              {labels.back}
            </button>
          )}
          <button ref={nextRef} type="button" onClick={next} className="rounded-lg bg-gold px-3.5 py-1.5 font-khmer text-xs font-semibold text-black hover:brightness-110 cursor-pointer">
            {last ? labels.done : labels.next}
          </button>
        </div>
      </div>
    </div>,
    host,
  );
}
