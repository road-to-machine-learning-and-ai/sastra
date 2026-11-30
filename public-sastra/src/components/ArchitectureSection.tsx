import { Layers } from "lucide-react";
import { KhmerCardCorners } from "./KhmerOrnaments";
import { useLanguage } from "../i18n/LanguageContext";
import { useScrollReveal } from "../hooks/useScrollReveal";

export function ArchitectureSection() {
  const { t, language } = useLanguage();
  const { ref, visible } = useScrollReveal();

  const km = language === "km";
  const stack = [
    {
      label: km ? "ចំណុចប្រទាក់អ្នកប្រើ (Frontend)" : "Frontend Client",
      tech: "React 19 + TypeScript + Vite + Tailwind CSS",
      desc: km ? "ការជជែក កន្លែងធ្វើការឯកសារ និងកម្មវិធីកែឯកសារ ជាភាសាខ្មែរ អង់គ្លេស បារាំង និងចិន។" : "Chat, document workspace and editor in Khmer, English, French and Chinese.",
    },
    {
      label: km ? "ម៉ាស៊ីនមេ API" : "Async API",
      tech: "Python 3.11 + FastAPI",
      desc: km ? "ចម្លើយបែប Streaming និងការចូលប្រើដោយសុវត្ថិភាពតាម Token។" : "Streaming answers and secure token sign-in.",
    },
    {
      label: km ? "ការអានអក្សរខ្មែរ (OCR)" : "Khmer Reading (OCR)",
      tech: "Google Gemini Vision",
      desc: km ? "ចម្លងទំព័រស្កេន និងសំណេរដៃ ទៅជាអត្ថបទខ្មែរដែលអាចកែបាន ព្រមទាំងរំលេចពាក្យដែលមិនប្រាកដ។" : "Transcribes scanned and handwritten pages into editable Khmer, flagging words it isn't sure of.",
    },
    {
      label: km ? "ការនាំចេញឯកសារ" : "Document Export",
      tech: "python-docx + ReportLab",
      desc: km ? "ឯកសារ Word និង PDF ជាមួយពុម្ពអក្សរខ្មែរ តារាង ទំហំក្រដាស និងរចនាប័ទ្មឯកសារ។" : "Word and PDF files with Khmer fonts, tables, paper sizes and document styles.",
    },
    {
      label: km ? "សំឡេងអាន AI" : "Speech Synthesis",
      tech: "Edge Neural TTS (Piseth & Sreymom)",
      desc: km ? "សំឡេងអានភាសាខ្មែរធម្មជាតិ ព្រមទាំងតួអង្គអ្នកនិទានផ្សេងៗ។" : "Natural Khmer read-aloud voices, plus storyteller personas.",
    },
    {
      label: km ? "ទិន្នន័យ" : "Storage",
      tech: "PostgreSQL 16 + SQLAlchemy (async)",
      desc: km ? "គណនី ការសន្ទនា ថតឯកសារ និងកំណែឯកសារ។" : "Accounts, conversations, folders and document versions.",
    },
  ];

  return (
    <section id="architecture" className="py-24 bg-[#0A0805] relative select-none border-t border-[#261E13]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div ref={ref} className={`text-center max-w-3xl mx-auto space-y-4 mb-16 transition-all duration-700 ${visible ? 'animate-fade-in-up' : 'opacity-0 translate-y-4'}`}>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3.5 py-1 text-xs font-semibold text-gold font-mono">
            <Layers className="h-3.5 w-3.5" />
            <span>{t.architecture.badge}</span>
          </div>
          <h2 className="font-heading text-2xl sm:text-4xl font-extrabold text-gold-gradient tracking-tight">
            {t.architecture.title}
          </h2>
          <p className="text-xs sm:text-sm text-stone-400 font-khmer leading-relaxed">
            {t.architecture.subtitle}
          </p>
        </div>

        {/* Stack Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {stack.map((item, i) => {
            const base = visible ? "animate-fade-in-up" : "opacity-0 translate-y-4";
            return (
              <div key={i} className={`rounded-3xl border border-[#342718] bg-[#120E09]/95 p-5 space-y-2 shadow-lg relative group hover:border-gold/50 transition-all ${base}`} style={visible ? { animationDelay: `${i * 0.08}s` } : undefined}>
                <KhmerCardCorners size="w-3.5 h-3.5" opacity="opacity-25 group-hover:opacity-65 transition-opacity" />

                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-mono font-bold text-gold/90 tracking-wider">
                    {item.label}
                  </span>
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                </div>
                <h4 className="text-sm font-bold text-stone-100 font-mono">
                  {item.tech}
                </h4>
                <p className="text-xs text-stone-400 font-khmer leading-relaxed">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
