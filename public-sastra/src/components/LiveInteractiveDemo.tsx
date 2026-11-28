import { ExternalLink, Film } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";

const VIDEO_ID = "9umW0PXzVX4";

export function LiveInteractiveDemo() {
  const { language } = useLanguage();

  return (
    <section id="demo" className="relative overflow-hidden border-y border-[#261E13] bg-[#080604] py-20 sm:py-24">
      <div className="pointer-events-none absolute left-1/2 top-1/3 h-[550px] w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-tr from-gold/15 via-amber-500/10 to-transparent blur-3xl sm:w-[1200px]" />
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-10 max-w-3xl space-y-3 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-4 py-1.5 font-mono text-[11px] font-semibold text-gold">
            <Film className="h-3.5 w-3.5" />
            {language === "km" ? "វីដេអូបង្ហាញសមត្ថភាព សាស្ត្រា AI" : "SASTRA AI VIDEO DEMO"}
          </div>
          <h2 className="font-heading text-3xl font-extrabold leading-tight tracking-tight text-gold-gradient sm:text-5xl">
            {language === "km" ? "ទស្សនាវីដេអូបង្ហាញសមត្ថភាព សាស្ត្រា AI" : "Watch Sastra AI in Action"}
          </h2>
          <p className="font-khmer text-sm leading-relaxed text-stone-400">
            {language === "km" ? "ទស្សនាវីដេអូណែនាំអំពី សាស្ត្រា AI។" : "See Sastra AI in the video below."}
          </p>
        </div>

        <div className="mx-auto max-w-5xl overflow-hidden rounded-[32px] border-2 border-gold/40 bg-[#120E09] shadow-[0_30px_90px_-20px_rgba(0,0,0,0.95)]">
          <div className="aspect-video w-full">
            <iframe
              className="h-full w-full"
              src={`https://www.youtube-nocookie.com/embed/${VIDEO_ID}`}
              title="Sastra AI video demo"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
              loading="lazy"
            />
          </div>
        </div>
        <div className="mt-5 text-center">
          <a
            href={`https://www.youtube.com/watch?v=${VIDEO_ID}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm font-semibold text-gold hover:underline"
          >
            {language === "km" ? "មើលនៅ YouTube" : "Watch on YouTube"}
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </div>
    </section>
  );
}
