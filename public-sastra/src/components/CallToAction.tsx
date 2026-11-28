import { ArrowRight, FileText, Languages, LockKeyhole, MessageSquareText } from "lucide-react";
import { KhmerLotusCrest } from "./KhmerOrnaments";
import { useLanguage } from "../i18n/LanguageContext";
import { useBookDemo } from "./BookDemoModal";

export function CallToAction() {
  const { t, language } = useLanguage();
  const { open: openDemo } = useBookDemo();
  const features = language === "km"
    ? [
        { icon: MessageSquareText, label: "សួរសំណួរ" },
        { icon: FileText, label: "បង្កើតឯកសារ" },
        { icon: Languages, label: "យល់ភាសាខ្មែរ" },
        { icon: LockKeyhole, label: "រក្សាភាពឯកជន" },
      ]
    : [
        { icon: MessageSquareText, label: "Ask anything" },
        { icon: FileText, label: "Create documents" },
        { icon: Languages, label: "Khmer language" },
        { icon: LockKeyhole, label: "Private by design" },
      ];

  return (
    <section className="relative overflow-hidden bg-[#080604] px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-[radial-gradient(ellipse_at_center,rgba(185,126,27,0.12),transparent_70%)]" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 overflow-hidden rounded-[28px] border border-gold/35 bg-[linear-gradient(125deg,#21180d_0%,#15100b_52%,#100c09_100%)] p-8 shadow-[0_30px_90px_rgba(0,0,0,0.35)] sm:p-12 lg:grid-cols-[1.2fr_0.8fr] lg:gap-16 lg:p-16">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-gold/10 blur-3xl" />
        <div className="relative">
          <div className="mb-7 flex items-center gap-3">
            <KhmerLotusCrest className="h-8 w-auto" />
            <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-gold/80">
              {language === "km" ? "ចាប់ផ្តើមជាមួយ សាស្ត្រា AI" : "START WITH SASTRA AI"}
            </span>
          </div>
          <h2 className="max-w-2xl font-heading text-3xl font-extrabold leading-[1.25] tracking-tight text-stone-50 sm:text-4xl lg:text-5xl">
            {t.cta.title}
          </h2>
          <p className="mt-5 max-w-xl font-khmer text-sm leading-7 text-stone-300 sm:text-base">
            {t.cta.subtitle}
          </p>
          <button
            type="button"
            onClick={openDemo}
            className="mt-8 inline-flex w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-[#f4cd60] to-[#d58a16] px-7 py-4 font-khmer text-sm font-bold text-[#1b1205] shadow-lg shadow-amber-700/20 transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold sm:w-auto sm:text-base cursor-pointer"
          >
            {t.cta.button}
            <ArrowRight className="h-5 w-5 shrink-0" />
          </button>
        </div>
        <div className="relative grid grid-cols-2 gap-3 sm:gap-4">
          {features.map(({ icon: Icon, label }, index) => (
            <div
              key={label}
              className={`flex min-h-32 flex-col justify-between rounded-2xl border border-gold/20 bg-white/[0.035] p-5 backdrop-blur-sm sm:min-h-36 ${index % 2 ? "lg:translate-y-6" : ""}`}
            >
              <Icon className="h-6 w-6 text-gold" strokeWidth={1.7} />
              <span className="font-khmer text-sm font-semibold text-stone-100 sm:text-base">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
