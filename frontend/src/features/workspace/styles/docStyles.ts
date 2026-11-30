import type { DocStyleId, WorkspaceBlock, WorkspaceContent } from "../types";
import { BODY, MOUL, SERIF } from "../templates/kit";

export type PaperFrameKind =
  | "none"
  | "kbach-emerald"
  | "kbach-gold"
  | "kbach-crimson"
  | "modern-bar"
  | "editorial-rule"
  | "palm-leaf"
  | "stone-stele"
  | "kraing-border";

export interface DocStyle {
  id: DocStyleId;
  name: { km: string; en: string };
  desc: { km: string; en: string };
  frame: PaperFrameKind;
  paperBg: string;
  inkColor: string;
  accentColor: string;
  secondaryAccent: string;
  borderColor: string;
  tableHeaderBg: string;
  headingFont: string;
  bodyFont: string;
  isDarkPaper?: boolean;
}

const KANTUMRUY = '"Kantumruy Pro", "Noto Sans Khmer", "Inter", sans-serif';
const SIEMREAP = '"Siemreap", "Battambang", "Noto Sans Khmer", serif';
const HANUMAN = '"Hanuman", "Noto Serif Khmer", serif';
const BAYON = '"Bayon", "Moul", "Kantumruy Pro", sans-serif';
const PREAHVIHEAR = '"Preahvihear", "Moul", "Kantumruy Pro", sans-serif';

export const DOC_STYLES: DocStyle[] = [
  {
    id: "official-state",
    name: { km: "រដ្ឋបាលផ្លូវការ", en: "Official State" },
    desc: { km: "ស្តង់ដាររដ្ឋបាលកម្ពុជា៖ អក្សរមូល និងបាត់ដំបងលើក្រដាសស្តង់ដារ", en: "Standard Cambodian civil & legal style: Moul headings + Battambang body" },
    frame: "none",
    paperBg: "#FAF8F2",
    inkColor: "#20241E",
    accentColor: "#1E3A8A",
    secondaryAccent: "#9A6B12",
    borderColor: "#262624",
    tableHeaderBg: "#EFEBE2",
    headingFont: MOUL,
    bodyFont: BODY,
  },
  {
    id: "ministry-kbach",
    name: { km: "ស៊ុមក្បាច់ក្រសួង", en: "Ministry Kbach" },
    desc: { km: "ស៊ុមក្បាច់បៃតងចាស់ និងក្បាលទ្វេភាសាពណ៌ខៀវរាជវាំង ព្រមទាំងត្រាកណ្តាល", en: "Ornate emerald Kbach border, royal-blue bilingual header & central crest" },
    frame: "kbach-emerald",
    paperBg: "#FDFCF8",
    inkColor: "#1E241E",
    accentColor: "#1E3A8A",
    secondaryAccent: "#14532D",
    borderColor: "#14532D",
    tableHeaderBg: "#E6EFE9",
    headingFont: MOUL,
    bodyFont: BODY,
  },
  {
    id: "royal-gold",
    name: { km: "ក្បាច់មាសអង្គរ", en: "Royal Angkor Gold" },
    desc: { km: "ស៊ុមក្បាច់មាស និងផ្កាឈូកអង្គរ អក្សរមូល និងសៀមរាប", en: "Gold Kbach scrollwork border with ceremonial Moul & Siemreap typography" },
    frame: "kbach-gold",
    paperBg: "#FFFDF6",
    inkColor: "#231F18",
    accentColor: "#9A6B12",
    secondaryAccent: "#78350F",
    borderColor: "#8A6218",
    tableHeaderBg: "#F6EED9",
    headingFont: MOUL,
    bodyFont: SIEMREAP,
  },
  {
    id: "ceremonial-crimson",
    name: { km: "ពិធីមង្គល និងប្រពៃណី", en: "Ceremonial Crimson" },
    desc: { km: "ស៊ុមក្បាច់ក្រហមលាយមាស សម្រាប់លិខិតអញ្ជើញ និងពិធីប្រពៃណីខ្មែរ", en: "Crimson & gold Kbach frame for invitations and cultural ceremonies" },
    frame: "kbach-crimson",
    paperBg: "#FDF9F3",
    inkColor: "#2B1818",
    accentColor: "#8B1E1E",
    secondaryAccent: "#B4861C",
    borderColor: "#8B1E1E",
    tableHeaderBg: "#F5E5E4",
    headingFont: MOUL,
    bodyFont: SIEMREAP,
  },
  {
    id: "modern-corporate",
    name: { km: "សហគ្រាសទំនើប", en: "Modern Enterprise" },
    desc: { km: "របារពណ៌មាសខាងលើ និងពុម្ពអក្សរ កន្ទុំរុយ ប្រូ សម្រាប់វិក្កយបត្រ និងអាជីវកម្ម", en: "Crisp white paper, gold accent bar & Kantumruy Pro geometric type" },
    frame: "modern-bar",
    paperBg: "#FFFFFF",
    inkColor: "#111827",
    accentColor: "#B45309",
    secondaryAccent: "#1E293B",
    borderColor: "#CBD5E1",
    tableHeaderBg: "#F1F5F9",
    headingFont: KANTUMRUY,
    bodyFont: KANTUMRUY,
  },
  {
    id: "academic-editorial",
    name: { km: "សិក្សា និងបោះពុម្ព", en: "Academic & Literary" },
    desc: { km: "បន្ទាត់ក្បាល-ជើងទំព័រសិក្សា ជាមួយពុម្ពអក្សរសេរីហ្វ និងហនុមាន", en: "Editorial umber rules with Noto Serif Khmer & Hanuman literary serif" },
    frame: "editorial-rule",
    paperBg: "#FCFBF7",
    inkColor: "#1C1917",
    accentColor: "#78350F",
    secondaryAccent: "#57534E",
    borderColor: "#78350F",
    tableHeaderBg: "#F3EFE6",
    headingFont: SERIF,
    bodyFont: HANUMAN,
  },
  {
    id: "palm-heritage",
    name: { km: "សាស្ត្រាស្លឹករឹត", en: "Palm-Leaf (Sastra)" },
    desc: { km: "ផ្ទៃស្លឹករឹតបុរាណ រន្ធចងខ្សែគូ និងបន្ទាត់ចារឹកប្រពៃណី", en: "Aged talipot palm parchment with traditional twin binding eyelets" },
    frame: "palm-leaf",
    paperBg: "#F5ECD7",
    inkColor: "#2A2118",
    accentColor: "#6B4423",
    secondaryAccent: "#8B6B3D",
    borderColor: "#8B6B3D",
    tableHeaderBg: "#E9DCC2",
    headingFont: MOUL,
    bodyFont: SERIF,
  },
  {
    id: "stone-stele",
    name: { km: "សិលាចារឹកថ្ម", en: "Stone Inscription" },
    desc: { km: "ស៊ុមថ្មប្រាសាទបុរាណ និងពុម្ពអក្សរបាយ័ន លើពណ៌ថ្មភក់", en: "Stepped Angkorian sandstone frame with Bayon display & serif body" },
    frame: "stone-stele",
    paperBg: "#EFEAE0",
    inkColor: "#23201C",
    accentColor: "#5C4033",
    secondaryAccent: "#6B6257",
    borderColor: "#6B6257",
    tableHeaderBg: "#E2DACE",
    headingFont: BAYON,
    bodyFont: SERIF,
  },
  {
    id: "kraing-black",
    name: { km: "ក្រាំងខ្មៅ", en: "Black Kraing" },
    desc: { km: "ក្រដាសក្រាំងខ្មៅបុរាណ សរសេរដោយដីសស-មាស និងផ្នត់បត់ក្រាំង", en: "Traditional blackened Streblus bark paper with chalk-ivory & gold ink" },
    frame: "kraing-border",
    paperBg: "#1E221D",
    inkColor: "#F2ECE1",
    accentColor: "#E5C058",
    secondaryAccent: "#D4AF37",
    borderColor: "#C59B27",
    tableHeaderBg: "#2B3029",
    headingFont: PREAHVIHEAR,
    bodyFont: SERIF,
    isDarkPaper: true,
  },
];

export const DOC_STYLE_MAP = new Map<DocStyleId, DocStyle>(DOC_STYLES.map((s) => [s.id, s]));

export function getDocStyle(id?: DocStyleId | null): DocStyle {
  return (id && DOC_STYLE_MAP.get(id)) || DOC_STYLES[0];
}

const KNOWN_INKS = new Set([
  "#20241E",
  "#262624",
  "#1E241E",
  "#1F241D",
  "#231F18",
  "#2B1818",
  "#111827",
  "#1C1917",
  "#2A2118",
  "#23201C",
  "#F2ECE1",
  "#F5F3EA",
]);

const KNOWN_ACCENTS = new Set(DOC_STYLES.flatMap((s) => [s.accentColor.toUpperCase(), s.secondaryAccent.toUpperCase()]));
const KNOWN_HEADING_FONTS = new Set(DOC_STYLES.map((s) => s.headingFont));
const KNOWN_BODY_FONTS = new Set(DOC_STYLES.map((s) => s.bodyFont));

function restyleBlock(block: WorkspaceBlock, nextStyle: DocStyle): WorkspaceBlock {
  const s = { ...block.style };
  const isHeading = block.type === "title" || block.type === "heading";

  if (!s.fontFamily || KNOWN_HEADING_FONTS.has(s.fontFamily) || KNOWN_BODY_FONTS.has(s.fontFamily)) {
    s.fontFamily = isHeading ? nextStyle.headingFont : nextStyle.bodyFont;
  }

  const col = s.color?.toUpperCase();
  if (col && KNOWN_INKS.has(col)) {
    s.color = nextStyle.inkColor;
  } else if (col && KNOWN_ACCENTS.has(col)) {
    s.color = nextStyle.accentColor;
  } else if (nextStyle.isDarkPaper && !col) {
    s.color = isHeading ? nextStyle.accentColor : nextStyle.inkColor;
  } else if (!nextStyle.isDarkPaper && col === "#F2ECE1") {
    s.color = nextStyle.inkColor;
  }

  return { ...block, style: s };
}

/**
 * Apply a researched Khmer document style across a document's paper and blocks,
 * updating the paper frame/palette and harmonising heading/body font pairings.
 */
export function applyDocStyle(content: WorkspaceContent, styleId: DocStyleId): WorkspaceContent {
  const target = getDocStyle(styleId);
  const paper = content.paper ?? { size: "A4", orientation: "portrait", margin: 20 };
  return {
    ...content,
    paper: { ...paper, style: styleId },
    pages: content.pages.map((p) => ({
      ...p,
      blocks: p.blocks.map((b) => restyleBlock(b, target)),
    })),
  };
}
