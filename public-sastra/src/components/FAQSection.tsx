import { useState } from "react";
import { ChevronDown, HelpCircle } from "lucide-react";
import { KhmerCardCorners } from "./KhmerOrnaments";
import { useLanguage } from "../i18n/LanguageContext";
import { useScrollReveal } from "../hooks/useScrollReveal";

const FAQS_KM = [
  {
    q: "តើសាស្ត្រា AI អាចធ្វើអ្វីខ្លះជាមួយឯកសារខ្មែររបស់ខ្ញុំ?",
    a: "ផ្ទុករូបថត ស្កេន ឬ PDF ហើយសាស្ត្រា AI នឹងបំលែងវាទៅជាអត្ថបទខ្មែរដែលអាចកែបាន។ ឯកសារដើមនៅជាប់នឹងអត្ថបទ បន្ទាត់នីមួយៗភ្ជាប់ទៅទីតាំងរបស់វាលើទំព័រ ហើយពាក្យដែលមិនប្រាកដត្រូវបានរំលេចឱ្យអ្នកពិនិត្យ។ បន្ទាប់មកអ្នកអាចកែ បកប្រែ សួរសំណួរអំពីវា ឬនាំចេញជា Word ឬ PDF។",
  },
  {
    q: "តើវាអានសំណេរដៃបានទេ?",
    a: "បាន។ អក្សរខ្មែរបោះពុម្ព និងសំណេរដៃ អាចអានបានទាំងពីរ។ សំណេរដៃពិបាកអានជាង ដូច្នេះសូមពិនិត្យពាក្យដែលបានរំលេច មុនពេលប្រើអត្ថបទ។ ប្រសិនបើអ្នកអនុញ្ញាត ការកែតម្រូវរបស់អ្នកនឹងជួយឱ្យសាស្ត្រា AI អានអក្សរខ្មែរបានកាន់តែប្រសើរ។",
  },
  {
    q: "តើខ្ញុំអាចបង្កើតឯកសារអ្វីខ្លះ?",
    a: "មានពុម្ពច្រើនជាង ៣០ តាមទម្រង់ខ្មែរត្រឹមត្រូវ៖ លិខិតរដ្ឋបាល ប្រកាស អនុក្រឹត្យ សេចក្ដីសម្រេច កិច្ចសន្យា វិក្កយបត្រ លិខិតអញ្ជើញ លិខិតអញ្ជើញអាពាហ៍ពិពាហ៍ លិខិតសរសើរ របាយការណ៍ កំណត់ហេតុប្រជុំ មេរៀន សារណា និងទម្រង់បេតិកភណ្ឌដូចជា សាស្ត្រាស្លឹករឹត និងសិលាចារឹក។ អ្នកក៏អាចសុំឱ្យ AI សរសេរឯកសារក្នុងការជជែក ហើយទាញយកជា Word ឬ PDF បានដែរ។",
  },
  {
    q: "តើវាគាំទ្រភាសាអ្វីខ្លះ?",
    a: "ភាសាខ្មែរ អង់គ្លេស បារាំង និងចិន សម្រាប់ផ្ទាំងកម្មវិធី ចម្លើយ និងការបកប្រែ។ ចម្លើយក៏អាចស្ដាប់តាមសំឡេងខ្មែរធម្មជាតិបានដែរ។",
  },
  {
    q: "តើវាអាចដំណើរការដោយគ្មានអ៊ីនធឺណិតបានទេ?",
    a: "បានមួយផ្នែក។ ប្រសិនបើស្ថាប័នរបស់អ្នកដំណើរការសាស្ត្រា AI លើម៉ាស៊ីនមេផ្ទាល់ខ្លួន ជាមួយម៉ាស៊ីន Gemma 4 ក្នុងស្រុក (Ollama) ចម្លើយជជែកនឹងមិនចេញពីម៉ាស៊ីនមេនោះឡើយ។ ការអានទំព័រស្កេន និងព័ត៌មានថ្មីៗ នៅតែត្រូវការអ៊ីនធឺណិត។",
  },
  {
    q: "តើទិន្នន័យរបស់ខ្ញុំមានភាពឯកជនទេ?",
    a: "ថតឯកសារ និងការសន្ទនារបស់អ្នក ជាកម្មសិទ្ធិរបស់គណនីអ្នក។ ឯកសាររបស់អ្នកត្រូវបានប្រើដើម្បីកែលម្អការអានអក្សរខ្មែរ លុះត្រាតែអ្នកធីក «ជួយកែលម្អការអានអក្សរខ្មែរ» លើឯកសារនោះ ហើយអ្នកអាចជ្រើសម៉ាស៊ីនដែលរក្សាការជជែកនៅលើម៉ាស៊ីនមេផ្ទាល់ខ្លួន។",
  },
  {
    q: "តើសាស្ត្រា AI គិតថ្លៃសេវាដែរឬទេ?",
    a: "អ្នកអាចសាកល្បងភ្លាមៗជាភ្ញៀវ ឬបង្កើតគណនីឥតគិតថ្លៃ ដើម្បីរក្សាថតឯកសារ និងការសន្ទនារបស់អ្នក។ សម្រាប់ស្ថាប័នដែលចង់ដំឡើងលើម៉ាស៊ីនមេផ្ទាល់ខ្លួន សូមកក់ការបង្ហាញជាមួយក្រុមការងាររបស់យើង។",
  },
];

const FAQS_EN = [
  {
    q: "What can Sastra AI do with my Khmer documents?",
    a: "Upload a photo, scan or PDF and Sastra AI turns it into editable Khmer text. The original stays beside the text, each line is linked to its place on the page, and uncertain words are highlighted for you to check. You can then edit it, translate it, ask questions about it, or export it to Word or PDF.",
  },
  {
    q: "Does it read handwriting?",
    a: "Yes. Both printed and handwritten Khmer work. Handwriting is harder to read, so check the highlighted words before you use the text. If you allow it, your corrections help Sastra AI read Khmer better.",
  },
  {
    q: "Which documents can I create?",
    a: "More than 30 templates in proper Khmer layout: official letters, prakas, sub-decrees, decisions, contracts, invoices, invitations, wedding invitations, letters of commendation, reports, meeting minutes, lessons, theses, and heritage formats such as palm-leaf manuscripts and stone inscriptions. You can also ask the AI in chat to write a document and download it as Word or PDF.",
  },
  {
    q: "Which languages are supported?",
    a: "Khmer, English, French and Chinese, for the interface, for answers and for translation. Answers can also be read aloud with natural Khmer voices.",
  },
  {
    q: "Can it work without the internet?",
    a: "Partly. If your organization runs Sastra AI on its own server with the local Gemma 4 engine (Ollama), chat answers never leave that server. Reading scanned pages and live news still need an internet connection.",
  },
  {
    q: "Is my data private?",
    a: "Your folders and conversations belong to your account. A document is used to improve Khmer reading only if you tick “Help improve Khmer reading” on it, and you can pick an engine that keeps chat on your own server.",
  },
  {
    q: "Is Sastra AI free?",
    a: "You can try it right away as a guest, or create a free account to keep your folders and conversations. Organizations that want it on their own servers can book a demo with our team.",
  },
];

export function FAQSection() {
  const { t, language } = useLanguage();
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const faqs = language === "km" ? FAQS_KM : FAQS_EN;
  const { ref, visible } = useScrollReveal();

  return (
    <section id="faq" className="py-24 bg-[#080604] relative select-none">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div ref={ref} className={`text-center space-y-4 mb-16 transition-all duration-700 ${visible ? 'animate-fade-in-up' : 'opacity-0 translate-y-4'}`}>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3.5 py-1 text-xs font-semibold text-gold font-mono">
            <HelpCircle className="h-3.5 w-3.5" />
            <span>{t.faq.badge}</span>
          </div>
          <h2 className="font-heading text-2xl sm:text-4xl font-extrabold text-gold-gradient tracking-tight">
            {t.faq.title}
          </h2>
        </div>

        <div className="space-y-4">
          {faqs.map((faq, idx) => {
            const isOpen = openIdx === idx;
            const base = visible ? "animate-fade-in-up" : "opacity-0 translate-y-4";
            return (
              <div
                key={idx}
                className={`rounded-3xl border border-[#342718] bg-[#120E09]/95 overflow-hidden transition-all shadow-md hover:border-gold/50 ${base}`}
                style={visible ? { animationDelay: `${idx * 0.06}s` } : undefined}
              >
                <button
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between p-5 sm:p-6 text-left cursor-pointer hover:bg-[#18130D] transition-colors"
                >
                  <span className="font-heading font-bold text-sm sm:text-base text-stone-100 pr-4">
                    {faq.q}
                  </span>
                  <ChevronDown
                    className={`h-5 w-5 text-gold shrink-0 transition-transform duration-200 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="p-5 sm:p-6 pt-0 border-t border-[#261E13] text-xs sm:text-sm font-khmer text-stone-300 leading-relaxed bg-[#0E0B07] animate-fade-in">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
