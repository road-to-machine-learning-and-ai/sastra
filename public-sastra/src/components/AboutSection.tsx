import { Flag, ShieldCheck, MapPin } from "lucide-react";
import { KhmerCardCorners } from "./KhmerOrnaments";
import { useLanguage } from "../i18n/LanguageContext";
import { useScrollReveal } from "../hooks/useScrollReveal";

const VALUE_ICONS = [Flag, ShieldCheck, MapPin];

export function AboutSection() {
  const { t } = useLanguage();
  const a = t.about;
  const { ref, visible } = useScrollReveal();

  return (
    <section id="about" className="py-24 bg-[#080604] relative select-none overflow-hidden">
      <div className="pointer-events-none absolute left-1/2 top-1/3 h-[500px] w-[800px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-tr from-gold/10 via-amber-500/8 to-transparent blur-3xl" />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div ref={ref} className={`text-center max-w-3xl mx-auto space-y-4 mb-14 transition-all duration-700 ${visible ? "animate-fade-in-up" : "opacity-0 translate-y-4"}`}>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3.5 py-1 text-xs font-semibold text-gold font-mono">
            <MapPin className="h-3.5 w-3.5" />
            <span>{a.badge}</span>
          </div>
          <h2 className="font-heading text-2xl sm:text-4xl font-extrabold text-gold-gradient tracking-tight">
            {a.title}
          </h2>
          <p className="text-xs sm:text-sm text-stone-400 font-khmer leading-relaxed">
            {a.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
          <div className="rounded-3xl border border-[#342718] bg-[#120E09]/95 p-7 space-y-3 shadow-lg">
            <h3 className="font-heading font-bold text-lg text-stone-100">{a.missionTitle}</h3>
            <p className="text-sm text-stone-400 font-khmer leading-relaxed">{a.missionBody}</p>
          </div>
          <div className="rounded-3xl border border-[#342718] bg-[#120E09]/95 p-7 space-y-3 shadow-lg">
            <h3 className="font-heading font-bold text-lg text-stone-100">{a.visionTitle}</h3>
            <p className="text-sm text-stone-400 font-khmer leading-relaxed">{a.visionBody}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {a.values.map((v, i) => {
            const Icon = VALUE_ICONS[i] || Flag;
            const base = visible ? "animate-fade-in-up" : "opacity-0 translate-y-4";
            return (
              <div
                key={i}
                className={`rounded-3xl border border-[#342718] bg-[#120E09]/95 p-6 space-y-4 shadow-lg hover:border-gold/60 hover:bg-[#18130C] transition-all group relative ${base}`}
                style={visible ? { animationDelay: `${i * 0.08}s` } : undefined}
              >
                <KhmerCardCorners size="w-4 h-4" opacity="opacity-30 group-hover:opacity-75 transition-opacity" />
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-gold/50 bg-gradient-to-br from-[#2D2111] via-[#1A140C] to-[#100C07] text-gold shadow-md group-hover:scale-105 transition-transform">
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="font-heading font-bold text-base text-stone-100 group-hover:text-gold transition-colors">
                  {v.title}
                </h3>
                <p className="text-xs text-stone-400 font-khmer leading-relaxed">{v.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}