import type { Dispatch, SetStateAction } from "react";
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";

export interface LightboxState {
  images: string[];
  index: number;
}

/** Fullscreen preview for user image attachments (keyboard navigation lives in ChatContainer). */
export function ImageLightbox({
  lightbox,
  setLightbox,
}: {
  lightbox: LightboxState;
  setLightbox: Dispatch<SetStateAction<LightboxState | null>>;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md animate-fade-in select-none"
      onClick={() => setLightbox(null)}
    >
      <div
        className="relative flex max-h-[92vh] max-w-[92vw] flex-col items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Toolbar */}
        <div className="absolute -top-12 inset-x-0 flex items-center justify-between text-white/90 px-2">
          <span className="text-xs font-mono font-medium">
            {lightbox.images.length > 1
              ? `${lightbox.index + 1} / ${lightbox.images.length}`
              : "Image Preview"}
          </span>
          <div className="flex items-center gap-2">
            <a
              href={lightbox.images[lightbox.index]}
              download={`cambo-ai-image-${lightbox.index + 1}.png`}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
              title="Download image"
            >
              <Download className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={() => setLightbox(null)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main Image */}
        <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-black/40 shadow-2xl">
          <img
            src={lightbox.images[lightbox.index]}
            alt={`Preview ${lightbox.index + 1}`}
            className="max-h-[82vh] max-w-full object-contain rounded-2xl"
          />
        </div>

        {/* Previous / Next Navigation Controls */}
        {lightbox.images.length > 1 && (
          <>
            <button
              type="button"
              onClick={() =>
                setLightbox((prev) =>
                  prev
                    ? {
                        ...prev,
                        index:
                          (prev.index - 1 + prev.images.length) %
                          prev.images.length,
                      }
                    : null,
                )
              }
              className="absolute -left-12 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/30 transition-all"
              aria-label="Previous image"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setLightbox((prev) =>
                  prev
                    ? {
                        ...prev,
                        index: (prev.index + 1) % prev.images.length,
                      }
                    : null,
                )
              }
              className="absolute -right-12 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/30 transition-all"
              aria-label="Next image"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
