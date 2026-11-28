import { ArrowRight, FileImage, FileText, ScanText, Sparkles } from "lucide-react";
import { CHAT_LOGIN_URL } from "../config/links";
import { useLanguage } from "../i18n/LanguageContext";

const copy = {
  km: {
    badge: "កន្លែងធ្វើការឯកសារ",
    title: "បំលែងឯកសារទៅជាអត្ថបទដែលអាចកែសម្រួល",
    description: "ផ្ទុករូបភាពឬឯកសារ មើលឯកសារដើមនៅខាងឆ្វេង ហើយពិនិត្យ កែសម្រួល និងរៀបចំអត្ថបទនៅខាងស្តាំ។",
    points: ["ផ្ទុករូបភាព និងឯកសារ", "អត្ថបទខ្មែរដែលអាចកែសម្រួល", "មើលឯកសារដើម និងលទ្ធផលជាមួយគ្នា"],
    button: "សាកល្បងកន្លែងធ្វើការឯកសារ",
    original: "ឯកសារដើម",
    editor: "អត្ថបទកែសម្រួល",
    heading: "ចំណងជើងឯកសារ",
    paragraph: "អត្ថបទដែលបានបំលែងបង្ហាញនៅទីនេះ ដើម្បីឱ្យអ្នកអាន ពិនិត្យ និងកែសម្រួលបានយ៉ាងងាយស្រួល។",
  },
  en: {
    badge: "DOCUMENT WORKSPACE",
    title: "Turn documents into editable text",
    description: "Upload an image or document, view the original beside the result, then review, edit, and format the text in one workspace.",
    points: ["Upload images and documents", "Edit Khmer text", "Compare source and result side by side"],
    button: "Try the document workspace",
    original: "Original",
    editor: "Editable text",
    heading: "Document title",
    paragraph: "Converted text appears here so you can read, review, and refine it with the original in view.",
  },
};

export function DocumentWorkspace() {
  const { language } = useLanguage();
  const c = copy[language];

  return (
    <section id="documents" className="relative overflow-hidden border-y border-[#261E13] bg-[#0b0805] px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[0.82fr_1.18fr]">
        <div>
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-4 py-1.5 font-mono text-xs font-semibold text-gold">
            <ScanText className="h-4 w-4" /> {c.badge}
          </div>
          <h2 className="font-heading text-3xl font-extrabold leading-tight text-gold-gradient sm:text-4xl lg:text-5xl">{c.title}</h2>
          <p className="mt-5 max-w-lg font-khmer text-sm leading-7 text-stone-300 sm:text-base">{c.description}</p>
          <ul className="mt-7 space-y-3">
            {c.points.map((point) => (
              <li key={point} className="flex items-start gap-3 font-khmer text-sm text-stone-200">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                {point}
              </li>
            ))}
          </ul>
          <a href={CHAT_LOGIN_URL} className="mt-9 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#f4cd60] to-[#d58a16] px-6 py-3.5 font-khmer text-sm font-bold text-[#1b1205] transition-transform hover:-translate-y-0.5">
            {c.button} <ArrowRight className="h-4 w-4" />
          </a>
        </div>

        <div className="overflow-hidden rounded-2xl border border-gold/30 bg-[#17120d] shadow-[0_30px_80px_rgba(0,0,0,0.45)]" aria-label={language === "km" ? "គំរូកន្លែងធ្វើការឯកសារ" : "Document workspace preview"}>
          <div className="flex items-center gap-2 border-b border-gold/20 px-4 py-3">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
            <span className="ml-3 font-mono text-[11px] text-stone-400">Sastra AI · Workspace</span>
          </div>
          <div className="grid min-h-[380px] grid-cols-2 gap-px bg-gold/15 sm:min-h-[440px]">
            <div className="bg-[#211a12] p-3 sm:p-5">
              <div className="mb-4 flex items-center gap-2 text-xs font-semibold text-gold"><FileImage className="h-4 w-4" />{c.original}</div>
              <div className="h-[320px] overflow-hidden rounded-lg border border-stone-400/20 bg-[#ddd7c7] p-4 shadow-inner sm:h-[370px] sm:p-6">
                <div className="mx-auto h-4 w-1/2 rounded bg-stone-600/25" />
                <div className="mt-6 space-y-5">
                  {[0, 1, 2, 3, 4].map((index) => (
                    <div key={index} className="rounded border border-sky-500/50 p-2">
                      <div className="h-2.5 w-full rounded bg-stone-600/30" />
                      <div className="mt-2 h-2.5 w-11/12 rounded bg-stone-600/25" />
                      <div className="mt-2 h-2.5 w-4/5 rounded bg-stone-600/20" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="bg-[#211a12] p-3 sm:p-5">
              <div className="mb-4 flex items-center gap-2 text-xs font-semibold text-gold"><FileText className="h-4 w-4" />{c.editor}</div>
              <div className="h-[320px] overflow-hidden rounded-lg bg-[#faf9f6] p-4 text-[#29251e] shadow-xl sm:h-[370px] sm:p-7">
                <div className="border-b border-stone-200 pb-4 text-center font-khmer text-sm font-bold sm:text-base">{c.heading}</div>
                <p className="mt-5 font-khmer text-[11px] leading-6 sm:text-xs">{c.paragraph}</p>
                <div className="mt-5 space-y-3">
                  <div className="h-2 w-full rounded bg-stone-300/70" />
                  <div className="h-2 w-11/12 rounded bg-stone-300/70" />
                  <div className="h-2 w-4/5 rounded bg-stone-300/70" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
