import { Landmark, GraduationCap, ScrollText, Building2, Newspaper, HeartHandshake } from "lucide-react";
import { KhmerCardCorners } from "./KhmerOrnaments";
import { useLanguage } from "../i18n/LanguageContext";
import { useScrollReveal } from "../hooks/useScrollReveal";

const ICONS = [Landmark, GraduationCap, ScrollText, Building2, Newspaper, HeartHandshake];

// Each case names templates and tools the app really has (frontend/src/features/workspace/templates).
const CASES_KM = [
  {
    category: "រដ្ឋបាល & ស្ថាប័នសាធារណៈ",
    categoryEn: "Government & Public Offices",
    description: "ឌីជីថលូបនីយកម្មលិខិត និងប្រកាសដែលបានរក្សាទុក រួចសរសេរលិខិតរដ្ឋបាល សេចក្ដីជូនដំណឹង និងសេចក្ដីសម្រេចថ្មីៗ ពីពុម្ពតាមទម្រង់រដ្ឋបាលខ្មែរ។",
    tags: ["លិខិតរដ្ឋបាល", "ប្រកាស & សេចក្ដីសម្រេច", "ឌីជីថលូបនីយកម្មបណ្ណសារ"],
  },
  {
    category: "សាលារៀន & សាកលវិទ្យាល័យ",
    categoryEn: "Schools & Universities",
    description: "បំលែងកំណត់ត្រាសំណេរដៃ និងសៀវភៅចាស់ៗទៅជាអត្ថបទ រៀបចំមេរៀន និងសារណាជាមួយពុម្ពសិក្សា ហើយសិក្សាវេយ្យាករណ៍ និងប្រវត្តិសាស្ត្រខ្មែរ។",
    tags: ["មេរៀន", "សារណាបញ្ចប់ការសិក្សា", "វេយ្យាករណ៍ខ្មែរ"],
  },
  {
    category: "បេតិកភណ្ឌ & ការស្រាវជ្រាវ",
    categoryEn: "Heritage & Research",
    description: "ចម្លងសាស្ត្រាស្លឹករឹត ក្រាំង និងសិលាចារឹក ដោយរក្សាឯកសារដើមនៅជាប់អត្ថបទ រួចរៀបចំជាពង្សាវតារ ឬជំពូកសៀវភៅ។",
    tags: ["សាស្ត្រាស្លឹករឹត", "សិលាចារឹក", "ពង្សាវតារ"],
  },
  {
    category: "អាជីវកម្ម & សហគ្រាសធុនតូច",
    categoryEn: "Businesses & SMEs",
    description: "រៀបចំកិច្ចសន្យា វិក្កយបត្រ របាយការណ៍ និងសេចក្ដីប្រកាសព័ត៌មាន ជាភាសាខ្មែរ និងអង់គ្លេស ហើយបកប្រែឯកសារអតិថិជនបានរហ័ស។",
    tags: ["កិច្ចសន្យា", "វិក្កយបត្រ", "របាយការណ៍"],
  },
  {
    category: "សារព័ត៌មាន & ទំនាក់ទំនង",
    categoryEn: "Media & Communications",
    description: "តាមដានព័ត៌មានកម្ពុជា និងពិភពលោក សង្ខេបរឿងរ៉ាវ និងសរសេរអត្ថបទកាសែត សេចក្ដីជូនដំណឹង និងសេចក្ដីប្រកាសព័ត៌មាន។",
    tags: ["សង្ខេបព័ត៌មាន", "អត្ថបទកាសែត", "សេចក្ដីប្រកាសព័ត៌មាន"],
  },
  {
    category: "គ្រួសារ & សហគមន៍",
    categoryEn: "Families & Communities",
    description: "បង្កើតលិខិតអញ្ជើញអាពាហ៍ពិពាហ៍ និងលិខិតសរសើរ ជាមួយស៊ុមក្បាច់ខ្មែរ ហើយសួរអ្វីក៏បានអំពីវប្បធម៌ និងប្រពៃណីខ្មែរ។",
    tags: ["លិខិតអញ្ជើញអាពាហ៍ពិពាហ៍", "លិខិតសរសើរ", "វប្បធម៌ខ្មែរ"],
  },
];

const CASES_EN = [
  {
    category: "Government & Public Offices",
    categoryEn: "រដ្ឋបាល & ស្ថាប័នសាធារណៈ",
    description: "Digitize archived letters and prakas, then write new official letters, notices and decisions from templates in proper administrative Khmer.",
    tags: ["Official Letters", "Prakas & Decisions", "Archive Digitization"],
  },
  {
    category: "Schools & Universities",
    categoryEn: "សាលារៀន & សាកលវិទ្យាល័យ",
    description: "Turn handwritten notes and old textbooks into text, prepare lessons and theses with academic templates, and study Khmer grammar and history.",
    tags: ["Lessons", "Academic Thesis", "Khmer Grammar"],
  },
  {
    category: "Heritage & Research",
    categoryEn: "បេតិកភណ្ឌ & ការស្រាវជ្រាវ",
    description: "Transcribe palm-leaf manuscripts, kraing and stone inscriptions with the original beside the text, then publish them as chronicles or book chapters.",
    tags: ["Palm-Leaf Manuscripts", "Inscriptions", "Chronicles"],
  },
  {
    category: "Businesses & SMEs",
    categoryEn: "អាជីវកម្ម & សហគ្រាសធុនតូច",
    description: "Draft contracts, invoices, reports and press releases in Khmer and English, and translate customer documents in seconds.",
    tags: ["Contracts", "Invoices", "Reports"],
  },
  {
    category: "Media & Communications",
    categoryEn: "សារព័ត៌មាន & ទំនាក់ទំនង",
    description: "Follow Cambodian and world headlines, summarize stories, and write newspaper articles, notices and press releases.",
    tags: ["News Summaries", "Newspaper Articles", "Press Releases"],
  },
  {
    category: "Families & Communities",
    categoryEn: "គ្រួសារ & សហគមន៍",
    description: "Make wedding invitations and letters of commendation with traditional Kbach frames, and ask anything about Khmer culture and customs.",
    tags: ["Wedding Invitations", "Commendations", "Khmer Culture"],
  },
];

export function UseCases() {
  const { t, language } = useLanguage();
  const cases = language === "km" ? CASES_KM : CASES_EN;
  const { ref, visible } = useScrollReveal();

  return (
    <section id="use-cases" className="py-24 bg-[#080604] relative select-none">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div ref={ref} className={`text-center max-w-3xl mx-auto space-y-4 mb-16 transition-all duration-700 ${visible ? 'animate-fade-in-up' : 'opacity-0 translate-y-4'}`}>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3.5 py-1 text-xs font-semibold text-gold font-mono">
            <Building2 className="h-3.5 w-3.5" />
            <span>{t.useCases.badge}</span>
          </div>
          <h2 className="font-heading text-2xl sm:text-4xl font-extrabold text-gold-gradient tracking-tight">
            {t.useCases.title}
          </h2>
          <p className="text-xs sm:text-sm text-stone-400 font-khmer leading-relaxed">
            {t.useCases.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {cases.map((uc, i) => {
            const Icon = ICONS[i] || Building2;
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

                <div className="space-y-1">
                  <h3 className="font-heading font-bold text-base text-stone-100 group-hover:text-gold transition-colors">
                    {uc.category}
                  </h3>
                  <h4 className="font-sans font-semibold text-xs text-gold/80">
                    {uc.categoryEn}
                  </h4>
                </div>

                <p className="text-xs text-stone-400 font-khmer leading-relaxed">
                  {uc.description}
                </p>

                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#261E13]">
                  {uc.tags.map((t) => (
                    <span key={t} className="rounded-md bg-[#1D160E] border border-gold/20 px-2 py-0.5 text-[10px] text-gold/90 font-mono">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
