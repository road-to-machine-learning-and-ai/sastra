import { memo } from "react";
import { useSelector } from "react-redux";
import {
  Languages,
  BookOpen,
  Flame,
  FileText,
  MessageCircle,
  Newspaper,
  Clapperboard,
} from "lucide-react";
import type { RootState } from "../store";
import { useTranslation } from "../i18n/useTranslation";

const HERO_CARD_CONFIGS = [
  { id: "angkor" as const, imgSrc: "/images/cards/card-angkor.webp", icon: MessageCircle },
  { id: "language" as const, imgSrc: "/images/cards/card-language.webp", icon: Languages },
  { id: "history" as const, imgSrc: "/images/cards/card-history.webp", icon: Newspaper },
  { id: "tech" as const, imgSrc: "/images/cards/card-tech.webp", icon: FileText },
  { id: "economy" as const, imgSrc: "/images/cards/card-economy.webp", icon: BookOpen },
];

const SUGGESTED_QUICK_PILL_CONFIGS = [
  { key: "popular" as const, icon: Flame },
  { key: "angkor" as const, icon: MessageCircle },
  { key: "laws" as const, icon: Languages },
  { key: "policies" as const, icon: Newspaper },
  { key: "startup" as const, icon: FileText },
  { key: "python" as const, icon: Clapperboard },
];

interface WelcomeScreenProps {
  onPick: (prompt: string) => void;
}

export default memo(function WelcomeScreen({ onPick }: WelcomeScreenProps) {
  const { t } = useTranslation();
  const currentUser = useSelector((s: RootState) => s.auth.user);
  const firstName = currentUser?.name?.split(" ")[0];

  return (
    // The block is vertically centred with auto margins rather than
    // justify-center: when it's taller than the screen it then scrolls from the
    // top instead of being cut off above.
    <div className="relative flex min-h-full w-full flex-col animate-fade-in">
      {/* Naga pillars in the side margins — only where there's room beside the cards */}
      <img
        src="/images/khmer-assets/khmer-naga-pillar-5.webp"
        alt=""
        className="hidden min-[1800px]:block absolute left-4 top-1/2 -translate-y-1/2 h-[420px] w-auto opacity-30 pointer-events-none"
      />
      <img
        src="/images/khmer-assets/khmer-naga-pillar-5.webp"
        alt=""
        className="hidden min-[1800px]:block absolute right-4 top-1/2 -translate-y-1/2 h-[420px] w-auto opacity-30 pointer-events-none -scale-x-100"
      />

      <div className="relative mx-auto my-auto flex w-full max-w-6xl flex-col items-center py-2 sm:py-6 [@media(max-height:820px)]:py-0">

      {/* ── Greeting ── */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-3xl px-2">
        <img
          src="/images/khmer-assets/khmer-angkor-monument-6.webp"
          alt=""
          className="h-14 sm:h-16 lg:h-20 min-[1800px]:h-24 [@media(max-height:820px)]:h-12 w-auto object-contain drop-shadow-[0_8px_24px_rgba(212,175,55,0.45)]"
        />
        {firstName && (
          <p className="mt-2 font-heading text-sm sm:text-base font-medium text-stone-700 dark:text-stone-300">
            {t.welcome.greeting} {firstName} 👋
          </p>
        )}
        <h1 className="mt-1.5 font-heading text-[26px] sm:text-[34px] lg:text-[40px] font-bold leading-[1.3] text-stone-900 dark:text-stone-100">
          {t.welcome.headlineStart}{" "}
          <span className="inline-block text-transparent bg-clip-text bg-gradient-to-b from-[#B38108] via-[#C99714] to-[#8C6103] dark:from-[#FFF2B2] dark:via-[#E5C058] dark:to-[#B88E1B] drop-shadow-[0_2px_14px_rgba(212,175,55,0.28)] dark:drop-shadow-[0_2px_14px_rgba(212,175,55,0.45)]">
            {t.welcome.headlineHighlight}
          </span>
        </h1>
        <p className="mt-2 font-khmer text-sm sm:text-[15px] leading-relaxed text-stone-600 dark:text-stone-400">
          {t.welcome.subtitle}
        </p>
      </div>

      {/* ── Topic cards: a swipeable row on phones, a grid from tablet up ── */}
      <ul
        className="relative z-10 mt-6 sm:mt-8 [@media(max-height:820px)]:mt-5 flex w-full gap-3 overflow-x-auto snap-x snap-mandatory pb-2 scrollbar-none sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:pb-0 lg:grid-cols-5"
      >
        {HERO_CARD_CONFIGS.map((cfg) => {
          const Icon = cfg.icon;
          const card = t.welcome.cards[cfg.id];
          return (
            <li key={cfg.id} className="w-[68%] shrink-0 snap-start sm:w-auto">
              <button
                type="button"
                onClick={() => onPick(card.prompt)}
                className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line-strong bg-surface/95 text-center shadow-md shadow-black/5 dark:shadow-xl dark:shadow-black/60 transition-colors duration-200 hover:border-gold/80 hover:bg-raised cursor-pointer"
              >
                <span className="relative block h-24 xl:h-28 w-full border-b border-line">
                  <span className="absolute inset-0 overflow-hidden">
                    <img
                      src={cfg.imgSrc}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                    />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-black/15" />
                  </span>
                  {/* Lotus medallion with the topic icon */}
                  <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 flex h-9 w-9 items-center justify-center rounded-full border-2 border-gold bg-surface text-amber-700 dark:text-gold shadow-[0_0_12px_rgba(212,175,55,0.4)]">
                    <img
                      src="/images/khmer-assets/khmer-medallion-lotus-4.webp"
                      alt=""
                      className="absolute inset-0 h-full w-full object-contain opacity-80"
                    />
                    <Icon className="relative h-4 w-4 drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]" />
                  </span>
                </span>

                <span className="flex flex-1 flex-col items-center gap-0.5 px-3.5 pb-4 pt-6">
                  <span className="font-heading text-[15px] font-semibold leading-snug text-stone-900 dark:text-stone-100 transition-colors group-hover:text-amber-700 dark:group-hover:text-gold">
                    {card.title}
                  </span>
                  <span className="text-xs font-medium text-amber-700/90 dark:text-gold/80">{card.subtitle}</span>
                  <span className="mt-1.5 font-khmer text-[12.5px] leading-snug text-stone-600 dark:text-stone-400">
                    {card.desc}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {/* ── Quick prompts ── */}
      <div className="relative z-10 mt-5 sm:mt-6 [@media(max-height:820px)]:mt-4 flex w-full gap-2 overflow-x-auto pb-1 scrollbar-none sm:flex-wrap sm:justify-center sm:overflow-visible sm:pb-0">
        {SUGGESTED_QUICK_PILL_CONFIGS.map((pillCfg) => {
          const Icon = pillCfg.icon;
          const pill = t.welcome.pills[pillCfg.key];
          return (
            <button
              key={pillCfg.key}
              type="button"
              onClick={() => onPick(pill.prompt)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-surface/90 px-3.5 py-2 font-khmer text-[13px] font-medium text-stone-700 dark:text-stone-300 transition-colors hover:border-gold/60 hover:bg-raised hover:text-amber-700 dark:hover:text-gold cursor-pointer"
            >
              <Icon className="h-3.5 w-3.5 text-amber-700/80 dark:text-gold/80" aria-hidden="true" />
              <span>{pill.label}</span>
            </button>
          );
        })}
      </div>
      </div>
    </div>
  );
});
