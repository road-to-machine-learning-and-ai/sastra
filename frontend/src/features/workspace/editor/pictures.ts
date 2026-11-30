/**
 * Pictures on the paper: where a picture's file is (a built-in element's URL, an upload's blob
 * URL fetched with the owner's token and kept for the session) and what a pick from the elements
 * panel adds to the page.
 */
import { useEffect, useState } from "react";
import { API_BASE, authHeaders } from "../../../config/api";
import type { ElementInfo, WorkspaceAsset } from "../types";

/** The drag-and-drop type for a picture dragged from the elements panel onto a page. */
export const PICTURE_DRAG = "application/x-sastra-picture";

export const elementUrl = (name: string) => `${API_BASE}/api/workspace/elements/${encodeURIComponent(name)}.svg`;

/** What an image shape's `src` points at. */
export function parseSrc(src: string | undefined): { kind: "element" | "asset"; id: string } | null {
  const m = /^(element|asset):([a-z0-9-]{1,64})$/.exec(src ?? "");
  return m ? { kind: m[1] as "element" | "asset", id: m[2] } : null;
}

/* Uploads: one fetch per picture per session, shared by every place that shows it. */
const assetUrls = new Map<string, Promise<string>>();

function loadAsset(id: string): Promise<string> {
  let p = assetUrls.get(id);
  if (!p) {
    p = fetch(`${API_BASE}/api/workspace/assets/${id}`, { headers: authHeaders() }).then(async (r) => {
      if (!r.ok) throw new Error(`picture ${id}: ${r.status}`);
      return URL.createObjectURL(await r.blob());
    });
    // A failure isn't remembered, so a picture that comes back (or a retry) loads.
    p.catch(() => assetUrls.delete(id));
    assetUrls.set(id, p);
  }
  return p;
}

/** Forget an upload (after deleting it). */
export function forgetAsset(id: string) {
  const p = assetUrls.get(id);
  assetUrls.delete(id);
  p?.then((url) => URL.revokeObjectURL(url)).catch(() => {});
}

/** The blob URL of an upload: undefined while loading, null when it can't be shown. */
export function useAssetUrl(id: string | null): string | null | undefined {
  const [url, setUrl] = useState<{ id: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    loadAsset(id).then(
      (u) => alive && setUrl({ id, url: u }),
      () => alive && setUrl({ id, url: null }),
    );
    return () => {
      alive = false;
    };
  }, [id]);
  if (!id) return null;
  return url?.id === id ? url.url : undefined;
}

/** What a pick adds to the page. */
export interface PictureChoice {
  src: string;
  /** Width / height of the picture. */
  aspect: number;
  /** Share of the page's width it takes. */
  width: number;
  stretch: boolean;
  recolor: boolean;
  /** Frames go behind the text and cover the page. */
  frame?: boolean;
}

export const elementChoice = (e: ElementInfo): PictureChoice => ({
  src: `element:${e.name}`, aspect: e.aspect, width: e.width, stretch: e.stretch, recolor: e.recolor, frame: e.category === "frame" && e.width >= 1,
});

export const assetChoice = (a: WorkspaceAsset): PictureChoice => ({
  src: `asset:${a.id}`, aspect: a.width / Math.max(1, a.height), width: 0.22, stretch: false, recolor: false,
});

