import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Maximize2, MoveHorizontal, ZoomIn, ZoomOut } from "lucide-react";
import { cn } from "../../../lib/utils";
import { ZOOM_MAX, ZOOM_MIN, ZOOM_PRESETS, clampZoom, stepZoom, type ZoomMode } from "./zoom";

export interface ZoomControlsLabels {
  zoomIn: string;
  zoomOut: string;
  zoomLevel: string;
  fitWidth: string;
  fitPage: string;
  actualSize: string;
}

export interface ZoomControlsProps {
  mode: ZoomMode;
  effectiveZoom: number;
  onMode: (mode: ZoomMode) => void;
  onZoom: (zoom: number) => void;
  labels: ZoomControlsLabels;
  min?: number;
  max?: number;
  presets?: readonly number[];
  showSlider?: boolean;
  showFitToggle?: boolean;
  menuDirection?: "up" | "down";
  compact?: boolean;
  className?: string;
  /** Name the editor tour finds it by. */
  tour?: string;
}

/** Ergonomic document zoom bar: -, optional slider, preset/fit menu popover, +, and quick Fit button. */
export function ZoomControls({
  mode,
  effectiveZoom,
  onMode,
  onZoom,
  labels,
  min = ZOOM_MIN,
  max = ZOOM_MAX,
  presets = ZOOM_PRESETS,
  showSlider = false,
  showFitToggle = true,
  menuDirection = "up",
  compact = false,
  className,
  tour,
}: ZoomControlsProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const pct = Math.round(effectiveZoom * 100);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const setCustom = (z: number) => {
    onMode("custom");
    onZoom(clampZoom(z, min, max));
  };

  return (
    <div ref={rootRef} data-tour={tour} className={cn("relative flex shrink-0 items-center gap-1", className)}>
      {showFitToggle && (
        <button
          type="button"
          onClick={() => onMode(mode === "fit-width" ? "fit-page" : "fit-width")}
          aria-pressed={mode !== "custom"}
          title={mode === "fit-width" ? labels.fitPage : labels.fitWidth}
          aria-label={mode === "fit-width" ? labels.fitPage : labels.fitWidth}
          className={cn(
            "hidden h-6 items-center gap-1 rounded-md px-1.5 font-khmer text-[11px] transition-colors sm:inline-flex cursor-pointer",
            mode !== "custom"
              ? "bg-gold/15 text-amber-800 dark:text-gold"
              : "text-stone-600 dark:text-stone-400 hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100",
          )}
        >
          {mode === "fit-page" ? <Maximize2 className="h-3 w-3" /> : <MoveHorizontal className="h-3 w-3" />}
          {!compact && <span className="hidden md:inline">{mode === "fit-page" ? labels.fitPage : labels.fitWidth}</span>}
        </button>
      )}

      <div className="flex items-center rounded-lg border border-line bg-surface/80 p-0.5">
        <button
          type="button"
          onClick={() => setCustom(stepZoom(effectiveZoom, -1, min, max))}
          disabled={effectiveZoom <= min + 0.005}
          className="flex h-6 w-6 items-center justify-center rounded-md text-stone-600 dark:text-stone-300 hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100 disabled:opacity-30 cursor-pointer"
          title={`${labels.zoomOut} (Ctrl −)`}
          aria-label={labels.zoomOut}
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>

        {showSlider && (
          <input
            type="range"
            min={Math.round(min * 100)}
            max={Math.round(max * 100)}
            step={5}
            value={pct}
            onChange={(e) => setCustom(Number(e.target.value) / 100)}
            aria-label={labels.zoomLevel}
            className="mx-1.5 hidden h-1.5 w-20 cursor-pointer appearance-none rounded-full bg-line-strong accent-[#D4AF37] xl:block"
          />
        )}

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`${labels.zoomLevel}: ${pct}%`}
          title={labels.zoomLevel}
          className="inline-flex h-6 min-w-[3.4rem] items-center justify-center gap-0.5 rounded-md px-1.5 text-[11px] font-medium tabular-nums text-stone-800 dark:text-stone-200 hover:bg-raised cursor-pointer"
        >
          <span>{pct}%</span>
          <ChevronDown className="h-2.5 w-2.5 opacity-60" />
        </button>

        <button
          type="button"
          onClick={() => setCustom(stepZoom(effectiveZoom, 1, min, max))}
          disabled={effectiveZoom >= max - 0.005}
          className="flex h-6 w-6 items-center justify-center rounded-md text-stone-600 dark:text-stone-300 hover:bg-raised hover:text-stone-900 dark:hover:text-stone-100 disabled:opacity-30 cursor-pointer"
          title={`${labels.zoomIn} (Ctrl +)`}
          aria-label={labels.zoomIn}
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
      </div>

      {open && (
        <div
          role="menu"
          aria-label={labels.zoomLevel}
          className={cn(
            "absolute right-0 z-[80] w-60 rounded-2xl border border-line-strong bg-surface p-2.5 shadow-2xl animate-scale-in",
            menuDirection === "up" ? "bottom-full mb-2" : "top-full mt-2",
          )}
        >
          {/* Slider + live readout */}
          <div className="mb-2 rounded-xl border border-line bg-panel/70 px-2.5 py-2">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="font-khmer font-medium text-stone-600 dark:text-stone-400">{labels.zoomLevel}</span>
              <span className="font-mono font-semibold tabular-nums text-amber-700 dark:text-gold">{pct}%</span>
            </div>
            <input
              type="range"
              min={Math.round(min * 100)}
              max={Math.round(max * 100)}
              step={5}
              value={pct}
              onChange={(e) => setCustom(Number(e.target.value) / 100)}
              aria-label={labels.zoomLevel}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-line-strong accent-[#D4AF37]"
            />
          </div>

          {/* Fit options */}
          <div className="space-y-0.5 border-b border-line pb-1.5">
            {([
              ["fit-width", MoveHorizontal, labels.fitWidth],
              ["fit-page", Maximize2, labels.fitPage],
            ] as const).map(([m, Icon, text]) => (
              <button
                key={m}
                type="button"
                role="menuitemradio"
                aria-checked={mode === m}
                onClick={() => {
                  onMode(m);
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-khmer text-xs transition-colors cursor-pointer",
                  mode === m ? "bg-gold/15 text-amber-800 dark:text-gold font-medium" : "text-stone-700 dark:text-stone-200 hover:bg-raised",
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1">{text}</span>
                {mode === m && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            ))}
            <button
              type="button"
              role="menuitemradio"
              aria-checked={mode === "custom" && Math.abs(effectiveZoom - 1) < 0.01}
              onClick={() => {
                setCustom(1);
                setOpen(false);
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-khmer text-xs transition-colors cursor-pointer",
                mode === "custom" && Math.abs(effectiveZoom - 1) < 0.01
                  ? "bg-gold/15 text-amber-800 dark:text-gold font-medium"
                  : "text-stone-700 dark:text-stone-200 hover:bg-raised",
              )}
            >
              <span className="w-3.5 text-center font-mono text-[10px]">1:1</span>
              <span className="flex-1">{labels.actualSize}</span>
              <span className="font-mono text-[10px] opacity-55">Ctrl+0</span>
            </button>
          </div>

          {/* Preset pills */}
          <div className="mt-2 grid grid-cols-4 gap-1">
            {presets.filter((p) => p >= min && p <= max).map((z) => {
              const active = mode === "custom" && Math.abs(effectiveZoom - z) < 0.01;
              return (
                <button
                  key={z}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setCustom(z);
                    setOpen(false);
                  }}
                  className={cn(
                    "rounded-lg border px-1 py-1 text-center text-[11px] font-medium tabular-nums transition-colors cursor-pointer",
                    active
                      ? "border-gold bg-gold/15 text-amber-800 dark:text-gold"
                      : "border-line text-stone-700 dark:text-stone-300 hover:border-gold/50 hover:bg-raised",
                  )}
                >
                  {Math.round(z * 100)}%
                </button>
              );
            })}
          </div>

          <p className="mt-2 border-t border-line pt-1.5 text-center font-mono text-[10px] text-stone-500 dark:text-stone-400">
            Ctrl + / − / 0 · Ctrl + Scroll
          </p>
        </div>
      )}
    </div>
  );
}
