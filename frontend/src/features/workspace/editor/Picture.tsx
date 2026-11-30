/**
 * Pictures on the paper: built-in elements (served as SVG files) and the owner's uploads (fetched
 * with their sign-in token, kept as blob URLs for the session). A recolourable element in a
 * chosen colour is drawn through a CSS mask, so any colour works without editing the SVG.
 */
import type { CSSProperties } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "../../../lib/utils";
import type { Shape } from "../types";
import { paperLen } from "./blocks";
import { elementUrl, parseSrc, useAssetUrl } from "./pictures";

/** A picture filling its box: what an image shape shows on the page, in previews and in the panel. */
export function PictureView({ src, fill, stretch, opacity, strokeWidth, stroke, className, alt = "" }: {
  src: string | undefined;
  fill?: string | null;
  stretch?: boolean;
  opacity?: number;
  strokeWidth?: number;
  stroke?: string;
  className?: string;
  alt?: string;
}) {
  const parsed = parseSrc(src);
  const assetUrl = useAssetUrl(parsed?.kind === "asset" ? parsed.id : null);
  const url = parsed?.kind === "element" ? elementUrl(parsed.id) : assetUrl;
  const box: CSSProperties = {
    opacity: opacity !== undefined && opacity < 1 ? opacity : undefined,
    outline: strokeWidth && strokeWidth > 0 ? `max(1px, ${paperLen(strokeWidth)}) solid ${stroke ?? "#262624"}` : undefined,
  };
  if (url === undefined) return <div className={cn("h-full w-full animate-pulse rounded-sm bg-stone-300/30", className)} style={box} />;
  if (!url || !parsed) {
    return (
      <div className={cn("flex h-full w-full items-center justify-center rounded-sm border border-dashed border-stone-400/70 text-stone-400", className)} style={box} role="img" aria-label={alt}>
        <ImageOff className="h-1/3 max-h-8 w-1/3 max-w-8" />
      </div>
    );
  }
  if (parsed.kind === "element" && fill) {
    const mask = `url("${url}")`;
    const size = stretch ? "100% 100%" : "contain";
    return (
      <div
        role="img"
        aria-label={alt}
        className={cn("h-full w-full", className)}
        style={{
          ...box,
          backgroundColor: fill,
          WebkitMaskImage: mask, maskImage: mask,
          WebkitMaskSize: size, maskSize: size,
          WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat",
          WebkitMaskPosition: "center", maskPosition: "center",
        }}
      />
    );
  }
  return (
    <img
      src={url}
      alt={alt}
      draggable={false}
      className={cn("block h-full w-full select-none", className)}
      style={{ ...box, objectFit: stretch ? "fill" : "contain" }}
    />
  );
}

/** An image shape as it appears on the paper. */
export function ShapePicture({ shape, alt }: { shape: Shape; alt?: string }) {
  return (
    <PictureView
      src={shape.src}
      fill={shape.fill}
      stretch={shape.stretch}
      opacity={shape.opacity}
      strokeWidth={shape.strokeWidth}
      stroke={shape.stroke}
      alt={alt}
    />
  );
}
