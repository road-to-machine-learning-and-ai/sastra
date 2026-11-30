import {
  BarChart3,
  BookOpen,
  Building2,
  CalendarDays,
  CircleHelp,
  Code2,
  Coins,
  Cpu,
  FileCode2,
  FileText,
  Globe,
  GraduationCap,
  Heart,
  History,
  Landmark,
  Languages,
  Leaf,
  Lightbulb,
  List,
  ListChecks,
  Map as MapIcon,
  Music,
  Newspaper,
  Scale,
  ScanText,
  Sparkles,
  Table2,
  Users,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import type { QuickActionId, SuggestionLanguage } from "./types";

export const QUICK_ACTION_ICONS: Record<QuickActionId, LucideIcon> = {
  explain_more: BookOpen,
  summarize: List,
  create_table: Table2,
  find_sources: Globe,
  translate: Languages,
  get_examples: Code2,
  generate_code: FileCode2,
  create_quiz: ListChecks,
  compare: Scale,
  create_document: FileText,
  extract_text: ScanText,
};

/** The server's icon names for follow-up questions (services/chat_suggestions.py ICONS). */
export const FOLLOW_UP_ICONS: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  landmark: Landmark,
  building: Building2,
  history: History,
  calendar: CalendarDays,
  book: BookOpen,
  list: List,
  table: Table2,
  globe: Globe,
  map: MapIcon,
  users: Users,
  lightbulb: Lightbulb,
  code: Code2,
  chart: BarChart3,
  file: FileText,
  languages: Languages,
  scale: Scale,
  graduation: GraduationCap,
  newspaper: Newspaper,
  heart: Heart,
  leaf: Leaf,
  coins: Coins,
  cpu: Cpu,
  music: Music,
  utensils: Utensils,
  help: CircleHelp,
};

/**
 * What each quick action sends, in the conversation's language: the reply follows the language
 * of the message, so an English request in a Khmer chat would switch the chat to English.
 * "{about}" names the answer's topic ("…your previous answer about integrals…"), so the reply
 * stays on it. "Find sources" says "on the web" (the web is searched with the message, so it names
 * the topic too); "Translate" names the target language; "Extract text" goes with the images.
 */
const PROMPTS: Record<SuggestionLanguage, Record<QuickActionId, string>> = {
  en: {
    explain_more: "Explain your previous answer{about} in more detail.",
    summarize: "Summarize your previous answer{about} in a few key points.",
    create_table: "Put the main information from your previous answer{about} into a table.",
    find_sources: "Find reliable sources on the web about {topic} that support your previous answer, with links.",
    translate: "Translate your previous answer into {language}.",
    get_examples: "Give practical examples of what your previous answer{about} explains.",
    generate_code: "Write code that puts your previous answer{about} into practice, with a short explanation.",
    create_quiz: "Make a short quiz, with answers, to test my understanding of your previous answer{about}.",
    compare: "Compare the main things discussed in your previous answer{about} clearly.",
    create_document: "Turn your previous answer{about} into a well-structured document.",
    extract_text: "Extract all the text from the images I attached.",
  },
  km: {
    explain_more: "សូមពន្យល់ចម្លើយមុនរបស់អ្នក{about}ឱ្យបានលម្អិតបន្ថែម។",
    summarize: "សូមសង្ខេបចម្លើយមុនរបស់អ្នក{about}ជាចំណុចសំខាន់ៗ។",
    create_table: "សូមដាក់ព័ត៌មានសំខាន់ៗពីចម្លើយមុនរបស់អ្នក{about}ជាតារាង។",
    find_sources: "សូមស្វែងរកលើអ៊ីនធឺណិតនូវប្រភពដែលគួរឱ្យទុកចិត្តអំពី {topic} ដែលគាំទ្រចម្លើយមុនរបស់អ្នក ព្រមទាំងតំណភ្ជាប់។",
    translate: "សូមបកប្រែចម្លើយមុនរបស់អ្នកជា{language}។",
    get_examples: "សូមផ្តល់ឧទាហរណ៍ជាក់ស្តែងនៃអ្វីដែលចម្លើយមុនរបស់អ្នក{about}បានពន្យល់។",
    generate_code: "សូមសរសេរកូដដែលអនុវត្តចម្លើយមុនរបស់អ្នក{about} ព្រមទាំងការពន្យល់ខ្លីៗ។",
    create_quiz: "សូមបង្កើតសំណួរសាកល្បងខ្លីមួយ ព្រមទាំងចម្លើយ ដើម្បីពិនិត្យការយល់ដឹងរបស់ខ្ញុំអំពីចម្លើយមុនរបស់អ្នក{about}។",
    compare: "សូមប្រៀបធៀបចំណុចសំខាន់ៗដែលបានលើកឡើងក្នុងចម្លើយមុនរបស់អ្នក{about}ឱ្យបានច្បាស់លាស់។",
    create_document: "សូមរៀបចំចម្លើយមុនរបស់អ្នក{about}ជាឯកសារដែលមានរចនាសម្ព័ន្ធល្អ។",
    extract_text: "សូមស្រង់អត្ថបទទាំងអស់ពីរូបភាពដែលខ្ញុំបានភ្ជាប់។",
  },
  fr: {
    explain_more: "Expliquez votre réponse précédente{about} plus en détail.",
    summarize: "Résumez votre réponse précédente{about} en quelques points clés.",
    create_table: "Présentez les informations principales de votre réponse précédente{about} sous forme de tableau.",
    find_sources: "Trouvez sur le web des sources fiables sur {topic} qui appuient votre réponse précédente, avec des liens.",
    translate: "Traduisez votre réponse précédente en {language}.",
    get_examples: "Donnez des exemples concrets de ce qu'explique votre réponse précédente{about}.",
    generate_code: "Écrivez du code qui met en pratique votre réponse précédente{about}, avec une courte explication.",
    create_quiz: "Créez un court quiz, avec les réponses, pour tester ma compréhension de votre réponse précédente{about}.",
    compare: "Comparez clairement les principaux éléments abordés dans votre réponse précédente{about}.",
    create_document: "Transformez votre réponse précédente{about} en un document bien structuré.",
    extract_text: "Extrayez tout le texte des images que j'ai jointes.",
  },
  zh: {
    explain_more: "请更详细地解释你上一个{about}回答。",
    summarize: "请用几个要点总结你上一个{about}回答。",
    create_table: "请把你上一个{about}回答中的主要信息整理成表格。",
    find_sources: "请在网上搜索关于{topic}的可靠来源，以支持你上一个回答，并附上链接。",
    translate: "请把你上一个回答翻译成{language}。",
    get_examples: "请举一些实际例子说明你上一个{about}回答的内容。",
    generate_code: "请编写代码来实践你上一个{about}回答的内容，并附上简短说明。",
    create_quiz: "请出一个带答案的小测验，检验我对你上一个{about}回答的理解。",
    compare: "请清楚地比较你上一个{about}回答中讨论的主要内容。",
    create_document: "请把你上一个{about}回答整理成一份结构清晰的文档。",
    extract_text: "请提取我所附图片中的全部文字。",
  },
};

/** "…about {topic}" in each language, inserted where a prompt says {about}. */
const ABOUT: Record<SuggestionLanguage, (topic: string) => string> = {
  en: (topic) => ` about ${topic}`,
  km: (topic) => `អំពី ${topic} `,
  fr: (topic) => ` sur ${topic}`,
  zh: (topic) => `关于${topic}的`,
};

/** Language names as written inside a message in each language ("…into English", "…ជាភាសាអង់គ្លេស"). */
const LANGUAGE_IN: Record<SuggestionLanguage, Record<SuggestionLanguage, string>> = {
  en: { km: "Khmer", en: "English", fr: "French", zh: "Chinese" },
  km: { km: "ភាសាខ្មែរ", en: "ភាសាអង់គ្លេស", fr: "ភាសាបារាំង", zh: "ភាសាចិន" },
  fr: { km: "khmer", en: "anglais", fr: "français", zh: "chinois" },
  zh: { km: "高棉语", en: "英语", fr: "法语", zh: "中文" },
};

/** The message a quick action sends, written in the conversation's language. */
export function quickActionPrompt(
  action: QuickActionId,
  language: SuggestionLanguage,
  values: { topic?: string; target?: SuggestionLanguage } = {},
): string {
  const template = PROMPTS[language]?.[action] ?? PROMPTS.en[action];
  const names = LANGUAGE_IN[language] ?? LANGUAGE_IN.en;
  const topic = (values.topic || "").trim();
  return template
    .replace("{about}", topic ? (ABOUT[language] ?? ABOUT.en)(topic) : "")
    .replace("{topic}", topic)
    .replace("{language}", values.target ? names[values.target] : "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+។/g, "។");
}
