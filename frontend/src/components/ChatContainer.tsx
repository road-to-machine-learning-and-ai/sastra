import { useState, useEffect } from "react";
import type { Message } from "../types/chat";
import type { AiProvider } from "../features/provider/providerSlice";
import { ImageLightbox, type LightboxState } from "./chat/ImageLightbox";
import { MessageBubble } from "./chat/MessageBubble";

interface ChatContainerProps {
  messages: Message[];
  isStreaming: boolean;
  provider: AiProvider;
}

export default function ChatContainer({
  messages,
  isStreaming,
  provider,
}: ChatContainerProps) {
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  // Keyboard navigation for Lightbox
  useEffect(() => {
    if (!lightbox) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightbox(null);
      if (e.key === "ArrowLeft" && lightbox.images.length > 1) {
        setLightbox((prev) =>
          prev
            ? {
                ...prev,
                index: (prev.index - 1 + prev.images.length) % prev.images.length,
              }
            : null,
        );
      }
      if (e.key === "ArrowRight" && lightbox.images.length > 1) {
        setLightbox((prev) =>
          prev
            ? {
                ...prev,
                index: (prev.index + 1) % prev.images.length,
              }
            : null,
        );
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightbox]);

  return (
    <>
      {/* Fullscreen Image Lightbox */}
      {lightbox && <ImageLightbox lightbox={lightbox} setLightbox={setLightbox} />}

      {/* Centered reading container */}
      <div className="mx-auto w-full max-w-3xl sm:max-w-3.5xl lg:max-w-4xl space-y-5 pb-6 pt-2">
        {messages.map((m, i) => (
          <MessageBubble
            key={`${m.role}-${m.timestamp || i}-${i}`}
            message={m}
            isLast={i === messages.length - 1}
            isStreaming={isStreaming}
            messageIndex={i}
            provider={provider}
            onOpenImageGallery={(images, index) =>
              setLightbox({ images, index })
            }
          />
        ))}
      </div>
    </>
  );
}
