/**
 * The elements panel (like Canva's): built-in Khmer ornaments, frames, dividers, icons and
 * placeholders, and the owner's uploaded pictures (their logo, a signature, photos). Click a
 * picture to add it to the page, or drag it onto the page. In "replace" mode a pick swaps the
 * selected picture instead.
 */
import { useMemo, useRef, useState, type DragEvent } from "react";
import { toast } from "react-hot-toast";
import { ImagePlus, Loader2, Search, Trash2, X } from "lucide-react";
import { cn } from "../../../lib/utils";
import { fmt } from "../../../lib/route";
import type { TranslationSchema } from "../../../i18n/translations";
import { apiErrorMessage, useDeleteAssetMutation, useGetElementsQuery, useListAssetsQuery, useUploadAssetMutation } from "../workspaceApi";
import { PictureView } from "./Picture";
import { assetChoice, elementChoice, elementUrl, forgetAsset, PICTURE_DRAG, type PictureChoice } from "./pictures";

type T = TranslationSchema["files"];

export type ElementsTab = "elements" | "uploads";

export function ElementsPanel({ t, locale, tab, onTab, replacing, onCancelReplace, onPick, onClose }: {
  t: T;
  locale: string;
  tab: ElementsTab;
  onTab: (tab: ElementsTab) => void;
  replacing: boolean;
  onCancelReplace: () => void;
  onPick: (choice: PictureChoice) => void;
  onClose: () => void;
}) {
  const km = locale === "km";
  return (
    <aside className="absolute inset-y-0 left-0 z-30 flex w-80 max-w-[90vw] flex-col border-r border-line bg-panel shadow-2xl lg:static lg:shadow-none" aria-label={t.elements}>
      <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
        <div className="flex flex-1 items-center gap-0.5 rounded-xl border border-line bg-surface p-0.5" role="tablist" aria-label={t.elements}>
          {([["elements", t.elementsTab], ["uploads", t.uploadsTab]] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => onTab(id)}
              className={cn(
                "flex-1 rounded-lg px-2 py-1.5 font-khmer text-xs font-medium transition-colors cursor-pointer",
                tab === id ? "bg-gold text-black" : "text-stone-700 hover:bg-raised dark:text-stone-300",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-600 hover:bg-raised dark:text-stone-400 cursor-pointer" aria-label={t.closeElements} title={t.closeElements}>
          <X className="h-4 w-4" />
        </button>
      </div>
      {replacing && (
        <div className="flex items-center gap-2 border-b border-gold/40 bg-gold/10 px-3 py-2 font-khmer text-xs text-amber-900 dark:text-gold" role="status">
          <span className="min-w-0 flex-1">{t.replacingHint}</span>
          <button type="button" onClick={onCancelReplace} className="rounded-md border border-gold/50 px-2 py-0.5 hover:bg-gold/20 cursor-pointer">{t.cancelReplace}</button>
        </div>
      )}
      {tab === "elements" ? <ElementsTabView t={t} km={km} onPick={onPick} /> : <UploadsTabView t={t} onPick={onPick} />}
      <p className="border-t border-line px-3 py-2 font-khmer text-[11px] text-stone-500 dark:text-stone-400">{t.dragHint}</p>
    </aside>
  );
}

function startDrag(e: DragEvent, choice: PictureChoice) {
  e.dataTransfer.setData(PICTURE_DRAG, JSON.stringify(choice));
  e.dataTransfer.effectAllowed = "copy";
}

const TILE = "group relative flex aspect-square items-center justify-center rounded-xl border border-line bg-surface p-2 transition-colors hover:border-gold/70 hover:bg-raised focus-visible:border-gold focus-visible:outline-none cursor-pointer";

function ElementsTabView({ t, km, onPick }: { t: T; km: boolean; onPick: (c: PictureChoice) => void }) {
  const { data, isLoading, isError } = useGetElementsQuery();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<string>("all");

  const query = q.trim().toLowerCase();
  const shown = useMemo(() => {
    const all = data?.elements ?? [];
    return all.filter((e) => (category === "all" || e.category === category) && (!query || `${e.km} ${e.en} ${e.tags} ${e.name}`.toLowerCase().includes(query)));
  }, [data, category, query]);
  const groups = (data?.categories ?? []).map((c) => ({ ...c, items: shown.filter((e) => e.category === c.id) })).filter((g) => g.items.length > 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2.5 px-3 pt-3">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t.elementsSearch}
            aria-label={t.elementsSearch}
            className="h-9 w-full rounded-xl border border-line bg-surface pl-8 pr-3 font-khmer text-[13px] text-stone-900 placeholder:text-stone-400 focus:border-gold/60 focus:outline-none dark:text-stone-100"
          />
        </label>
        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {[{ id: "all", km: t.elementsAll, en: t.elementsAll }, ...(data?.categories ?? [])].map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={category === c.id}
              onClick={() => setCategory(c.id)}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 font-khmer text-[11px] transition-colors cursor-pointer",
                category === c.id ? "border-gold bg-gold/15 text-amber-800 dark:text-gold" : "border-line text-stone-600 hover:border-line-strong dark:text-stone-400",
              )}
            >
              {km ? c.km : c.en}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 scrollbar-thin">
        {isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-gold" /></div>
        ) : isError ? (
          <p className="py-6 text-center font-khmer text-xs text-rose-600 dark:text-rose-300">{t.failed}</p>
        ) : groups.length === 0 ? (
          <p className="py-6 text-center font-khmer text-xs text-stone-500">{fmt(t.noElements, { q })}</p>
        ) : (
          groups.map((g) => (
            <section key={g.id} className="pt-3">
              <h3 className="mb-2 font-khmer text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">{km ? g.km : g.en}</h3>
              <div className="grid grid-cols-3 gap-2">
                {g.items.map((e) => {
                  const label = km ? e.km : e.en;
                  const choice = elementChoice(e);
                  return (
                    <button
                      key={e.name}
                      type="button"
                      draggable
                      onDragStart={(ev) => startDrag(ev, choice)}
                      onClick={() => onPick(choice)}
                      className={TILE}
                      title={label}
                      aria-label={label}
                    >
                      <img src={elementUrl(e.name)} alt="" loading="lazy" draggable={false} className="max-h-full max-w-full object-contain" />
                    </button>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}

function UploadsTabView({ t, onPick }: { t: T; onPick: (c: PictureChoice) => void }) {
  const { data: assets = [], isLoading } = useListAssetsQuery();
  const [upload, { isLoading: uploading }] = useUploadAssetMutation();
  const [remove] = useDeleteAssetMutation();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const send = async (files: FileList | File[] | null) => {
    for (const file of Array.from(files ?? [])) {
      try {
        await upload(file).unwrap();
      } catch (err) {
        toast.error(apiErrorMessage(err, t.pictureUploadFailed));
      }
    }
  };
  const drop = (e: DragEvent) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    setOver(false);
    void send(e.dataTransfer.files);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-3 pt-3">
        <div
          onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
          className={cn("rounded-xl border border-dashed p-3 text-center transition-colors", over ? "border-gold bg-gold/10" : "border-line-strong")}
        >
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={uploading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gold px-3 py-2 font-khmer text-[13px] font-semibold text-black hover:brightness-110 disabled:opacity-60 cursor-pointer"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            {uploading ? t.pictureUploading : t.uploadPicture}
          </button>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            hidden
            onChange={(e) => {
              void send(e.target.files);
              e.target.value = "";
            }}
          />
          <p className="mt-2 font-khmer text-[11px] leading-relaxed text-stone-500 dark:text-stone-400">{t.uploadHint}</p>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 scrollbar-thin">
        {isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-gold" /></div>
        ) : assets.length === 0 ? (
          <p className="py-6 text-center font-khmer text-xs leading-relaxed text-stone-500 dark:text-stone-400">{t.uploadsEmpty}</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {assets.map((a) => {
              const choice = assetChoice(a);
              return (
                <div key={a.id} className="relative">
                  <button
                    type="button"
                    draggable
                    onDragStart={(ev) => startDrag(ev, choice)}
                    onClick={() => onPick(choice)}
                    className={TILE}
                    title={a.name}
                    aria-label={a.name}
                  >
                    <PictureView src={choice.src} alt="" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm(fmt(t.deletePictureConfirm, { name: a.name }))) return;
                      try {
                        await remove(a.id).unwrap();
                        forgetAsset(a.id);
                      } catch (err) {
                        toast.error(apiErrorMessage(err, t.failed));
                      }
                    }}
                    className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-md bg-black/60 text-white opacity-0 transition-opacity hover:bg-rose-600 focus:opacity-100 group-hover:opacity-100 [div:hover>&]:opacity-100 cursor-pointer"
                    aria-label={`${t.deletePicture}: ${a.name}`}
                    title={t.deletePicture}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
