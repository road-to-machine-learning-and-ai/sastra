/**
 * Ready-made Khmer documents to start from: official instruments, office paperwork, an agreement,
 * transcription sheets for heritage texts, and publishing layouts. Blanks ("......") mark what to
 * fill in; nothing names a real person.
 *
 * Identity and civil-status papers (ID card, passport, birth or marriage certificate, family or
 * residence book, land title, diploma) are deliberately not here: only the authorities issue
 * them, and a fillable copy would only serve to forge one. To digitise such a paper, upload a
 * scan and the editor rebuilds it.
 */
import { newBlockId } from "../editor/blocks";
import { applyDocStyle } from "../styles/docStyles";
import { COMMUNITY_TEMPLATES } from "./community";
import { GOVERNMENT_TEMPLATES } from "./government";
import type { DocStyleId, WorkspaceContent } from "../types";
import {
  A4, addressee, article, bilingualMinistryHeader, block, body, bullet, cite, D, dates, DD, decide, doc, docTitle,
  HANUMAN, KANTUMRUY, landscapeDoc, LINE, moul, MOUL, motto, note, office, page, recipients, SERIF, SIEMREAP, signature,
  signaturesSideBySide, solarDate, styledDoc, sub, subject, table,
} from "./kit";

export type TemplateCategory = "blank" | "legal" | "office" | "ceremony" | "career" | "business" | "agreement" | "heritage" | "publishing";
export const TEMPLATE_CATEGORIES: TemplateCategory[] = ["blank", "office", "legal", "ceremony", "career", "business", "agreement", "heritage", "publishing"];

export interface DocTemplate {
  id: string;
  category: TemplateCategory;
  style: DocStyleId;
  name: { km: string; en: string };
  desc: { km: string; en: string };
  /** A fresh copy (new block ids every time). */
  build: () => WorkspaceContent;
}

/** "ស្ដីពី" and the subject, under a document's name. */
const about = () => [moul("ស្ដីពី", { fontSize: 16 }), moul(DD, { fontSize: 16, spacingAfter: 6 })];

/* ───────────────────────── Legal instruments ───────────────────────── */

const law = (): WorkspaceContent =>
  doc([
    ...motto(),
    docTitle("ច្បាប់", { fontSize: 23 }),
    ...about(),
    moul("ជំពូកទី ១", { fontSize: 15, spacingBefore: 4 }),
    moul("បទប្បញ្ញត្តិទូទៅ", { fontSize: 15, spacingAfter: 4 }),
    article("មាត្រា ១.-", `ច្បាប់នេះមានគោលបំណង${LINE}`),
    article("មាត្រា ២.-", `ច្បាប់នេះមានគោលដៅ${LINE}`),
    article("មាត្រា ៣.-", `ច្បាប់នេះមានវិសាលភាពអនុវត្តចំពោះ${LINE}`),
    moul("ជំពូកទី ២", { fontSize: 15, spacingBefore: 4 }),
    moul(DD, { fontSize: 15, spacingAfter: 4 }),
    article("មាត្រា ៤.-", LINE),
    article("មាត្រា ៥.-", LINE),
    moul("ជំពូកទី ៣", { fontSize: 15, spacingBefore: 4 }),
    moul("អវសានប្បញ្ញត្តិ", { fontSize: 15, spacingAfter: 4 }),
    article("មាត្រា ៦.-", "បទប្បញ្ញត្តិទាំងឡាយណាដែលផ្ទុយនឹងច្បាប់នេះ ត្រូវទុកជានិរាករណ៍។"),
    body("ច្បាប់នេះត្រូវបានអនុម័តដោយរដ្ឋសភានៃព្រះរាជាណាចក្រកម្ពុជា នៅថ្ងៃទី........ ខែ............ ឆ្នាំ.......... នាសម័យប្រជុំរដ្ឋសភាលើកទី...... នីតិកាលទី......។", { spacingBefore: 6 }),
    solarDate("រាជធានីភ្នំពេញ"),
    ...signature(["ប្រធានរដ្ឋសភា"]),
  ]);

const royalDecree = (): WorkspaceContent =>
  doc([
    ...motto(),
    body("នស/រកត/............/............", { align: "left", spacingAfter: 0 }),
    docTitle("ព្រះរាជក្រឹត្យ"),
    ...about(),
    moul("យើង", { fontSize: 16 }),
    moul(DD, { fontSize: 15 }),
    moul("ព្រះមហាក្សត្រ នៃព្រះរាជាណាចក្រកម្ពុជា", { fontSize: 15, spacingAfter: 4 }),
    cite("បានទតព្រះនេត្រលើរដ្ឋធម្មនុញ្ញនៃព្រះរាជាណាចក្រកម្ពុជា"),
    cite(`បានទតព្រះនេត្រលើព្រះរាជក្រឹត្យលេខ ............ ចុះថ្ងៃទី........ ខែ............ ឆ្នាំ.......... ស្ដីពី${DD}`),
    cite(`បានទតព្រះនេត្រលើព្រះរាជក្រមលេខ ............ ចុះថ្ងៃទី........ ខែ............ ឆ្នាំ.......... ដែលប្រកាសឱ្យប្រើច្បាប់ស្ដីពី${DD}`),
    cite(`តាមសំណើរបស់${DD}`),
    decide(),
    article("មាត្រា ១.-", LINE),
    article("មាត្រា ២.-", LINE),
    article("មាត្រា ៣.-", "ព្រះរាជក្រឹត្យនេះមានអានុភាពចាប់ពីថ្ងៃឡាយព្រះហស្តលេខាតទៅ។"),
    solarDate("ធ្វើនៅព្រះបរមរាជវាំង"),
    moul("ព្រះហស្តលេខា និងព្រះលញ្ឆករ", { indent: 270, fontSize: 15, spacingAfter: 8 }),
    moul("បានយកសេចក្ដីក្រាបបង្គំទូលថ្វាយ", { align: "left", fontSize: 14 }),
    moul("សូមឡាយព្រះហស្តលេខា", { align: "left", fontSize: 14 }),
    moul("នាយករដ្ឋមន្ត្រី", { align: "left", fontSize: 14, spacingAfter: 64 }),
    moul(DD, { align: "left", fontSize: 14 }),
  ]);

const subDecree = (): WorkspaceContent =>
  doc([
    ...motto(),
    ...office(["រាជរដ្ឋាភិបាលកម្ពុជា"], "លេខ៖ ............ អនក្រ.បក"),
    docTitle("អនុក្រឹត្យ"),
    ...about(),
    moul("រាជរដ្ឋាភិបាល", { fontSize: 16, spacingAfter: 4 }),
    cite("បានឃើញរដ្ឋធម្មនុញ្ញនៃព្រះរាជាណាចក្រកម្ពុជា"),
    cite("បានឃើញព្រះរាជក្រឹត្យលេខ ............ ចុះថ្ងៃទី........ ខែ............ ឆ្នាំ.......... ស្ដីពីការតែងតាំងរាជរដ្ឋាភិបាលកម្ពុជា"),
    cite("បានឃើញព្រះរាជក្រមលេខ ............ ចុះថ្ងៃទី........ ខែ............ ឆ្នាំ.......... ដែលប្រកាសឱ្យប្រើច្បាប់ស្ដីពីការរៀបចំ និងការប្រព្រឹត្តទៅនៃគណៈរដ្ឋមន្ត្រី"),
    cite(`យោងតាមសំណើរបស់${DD}`),
    cite("ស្របតាមការឯកភាពរបស់អង្គប្រជុំពេញអង្គគណៈរដ្ឋមន្ត្រី នាថ្ងៃទី........ ខែ............ ឆ្នាំ.........."),
    decide(),
    article("មាត្រា ១.-", LINE),
    article("មាត្រា ២.-", LINE),
    article("មាត្រា ៣.-", "បទប្បញ្ញត្តិទាំងឡាយណាដែលផ្ទុយនឹងអនុក្រឹត្យនេះ ត្រូវទុកជានិរាករណ៍។"),
    article("មាត្រា ៤.-", `រដ្ឋមន្ត្រីទទួលបន្ទុកទីស្ដីការគណៈរដ្ឋមន្ត្រី រដ្ឋមន្ត្រីក្រសួង${D} និងរដ្ឋមន្ត្រីក្រសួង ស្ថាប័នពាក់ព័ន្ធ ត្រូវទទួលបន្ទុកអនុវត្តអនុក្រឹត្យនេះ តាមភារកិច្ចរៀងៗខ្លួន ចាប់ពីថ្ងៃចុះហត្ថលេខាតទៅ។`),
    solarDate("រាជធានីភ្នំពេញ"),
    ...signature(["នាយករដ្ឋមន្ត្រី"], { gap: 64 }),
    ...recipients(["ក្រសួងព្រះបរមរាជវាំង", "ដូចមាត្រា ៤", "រាជកិច្ច", "ឯកសារ-កាលប្បវត្តិ"]),
  ]);

/** Prakas, decision and deika share one shape: grounds, "សម្រេច", then ប្រការ. */
const ministerial = (opts: { name: string; header: string[]; ref: string; authority: string; grounds: string[]; who: string; signer: string; copies: string[] }) =>
  doc([
    ...motto(),
    ...office(opts.header, opts.ref),
    docTitle(opts.name),
    ...about(),
    moul(opts.authority, { fontSize: 15, spacingAfter: 4 }),
    ...opts.grounds.map(cite),
    decide(),
    article("ប្រការ ១.-", LINE),
    article("ប្រការ ២.-", LINE),
    article("ប្រការ ៣.-", `បទប្បញ្ញត្តិទាំងឡាយណាដែលផ្ទុយនឹង${opts.name}នេះ ត្រូវទុកជានិរាករណ៍។`),
    article("ប្រការ ៤.-", `${opts.who} ត្រូវទទួលបន្ទុកអនុវត្ត${opts.name}នេះ ចាប់ពីថ្ងៃចុះហត្ថលេខាតទៅ។`),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature([opts.signer], { gap: 64 }),
    ...recipients(opts.copies),
  ]);

const prakas = () =>
  ministerial({
    name: "ប្រកាស",
    header: [`ក្រសួង${D}`],
    ref: "លេខ៖ ............ ប្រក.",
    authority: `រដ្ឋមន្ត្រីក្រសួង${D}`,
    grounds: [
      "បានឃើញរដ្ឋធម្មនុញ្ញនៃព្រះរាជាណាចក្រកម្ពុជា",
      "បានឃើញព្រះរាជក្រឹត្យលេខ ............ ចុះថ្ងៃទី........ ខែ............ ឆ្នាំ.......... ស្ដីពីការតែងតាំងរាជរដ្ឋាភិបាលកម្ពុជា",
      `បានឃើញអនុក្រឹត្យលេខ ............ ចុះថ្ងៃទី........ ខែ............ ឆ្នាំ.......... ស្ដីពីការរៀបចំ និងការប្រព្រឹត្តទៅនៃក្រសួង${D}`,
      `យោងតាមការចាំបាច់របស់ក្រសួង${D}`,
    ],
    who: "អគ្គលេខាធិការ អគ្គនាយក ប្រធាននាយកដ្ឋាន និងអង្គភាពពាក់ព័ន្ធក្រោមឱវាទក្រសួង",
    signer: "រដ្ឋមន្ត្រី",
    copies: ["ទីស្ដីការគណៈរដ្ឋមន្ត្រី", "ដូចប្រការ ៤", "ឯកសារ-កាលប្បវត្តិ"],
  });

const decision = () =>
  ministerial({
    name: "សេចក្ដីសម្រេច",
    header: [DD],
    ref: "លេខ៖ ............",
    authority: DD,
    grounds: ["បានឃើញរដ្ឋធម្មនុញ្ញនៃព្រះរាជាណាចក្រកម្ពុជា", `បានឃើញ${DD}`, `បានឃើញ${DD}`, `យោងតាមការចាំបាច់របស់${DD}`],
    who: DD,
    signer: DD,
    copies: ["ដូចប្រការ ៤", "ឯកសារ-កាលប្បវត្តិ"],
  });

const deika = () =>
  ministerial({
    name: "ដីកា",
    header: [`រដ្ឋបាលខេត្ត${D}`],
    ref: "លេខ៖ ............",
    authority: `អភិបាលនៃគណៈអភិបាលខេត្ត${D}`,
    grounds: [
      "បានឃើញរដ្ឋធម្មនុញ្ញនៃព្រះរាជាណាចក្រកម្ពុជា",
      "បានឃើញព្រះរាជក្រមលេខ ............ ចុះថ្ងៃទី........ ខែ............ ឆ្នាំ.......... ដែលប្រកាសឱ្យប្រើច្បាប់ស្ដីពីការគ្រប់គ្រងរដ្ឋបាលរាជធានី ខេត្ត ក្រុង ស្រុក ខណ្ឌ",
      `បានឃើញ${DD}`,
      `យោងតាមការចាំបាច់របស់រដ្ឋបាលខេត្ត${D}`,
    ],
    who: "នាយករដ្ឋបាលខេត្ត ប្រធានមន្ទីរ អង្គភាពពាក់ព័ន្ធ និងសាមីខ្លួន",
    signer: "អភិបាលខេត្ត",
    copies: ["ក្រសួងមហាផ្ទៃ", "ដូចប្រការ ៤", "ឯកសារ-កាលប្បវត្តិ"],
  });

const circular = (): WorkspaceContent =>
  doc([
    ...motto(),
    ...office([`ក្រសួង${D}`], "លេខ៖ ............ សរ"),
    docTitle("សារាចរ"),
    ...about(),
    body(`ដើម្បី${LINE} ក្រសួង${D} សូមណែនាំដល់${DD} ឱ្យអនុវត្តដូចតទៅ៖`),
    body(`១. ${LINE}`, { indent: 24, spacingAfter: 0 }),
    body(`២. ${LINE}`, { indent: 24, spacingAfter: 0 }),
    body(`៣. ${LINE}`, { indent: 24 }),
    body(`ក្រសួង${D} សូមឱ្យ${DD} យកចិត្តទុកដាក់អនុវត្តសារាចរនេះ ឱ្យមានប្រសិទ្ធភាពខ្ពស់ ចាប់ពីថ្ងៃចុះហត្ថលេខាតទៅ។`),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature(["រដ្ឋមន្ត្រី"]),
    ...recipients(["ដូចខាងលើ", "ឯកសារ-កាលប្បវត្តិ"]),
  ]);

/* ───────────────────────── Office paperwork ───────────────────────── */

const officialLetter = (): WorkspaceContent =>
  doc([
    ...motto(),
    ...office([`ក្រសួង${D}`, `នាយកដ្ឋាន${D}`], "លេខ៖ ............"),
    ...addressee("សូមគោរពជូន", `ឯកឧត្តម / លោកជំទាវ ${DD}`),
    subject("កម្មវត្ថុ៖", LINE),
    subject("យោង៖", LINE, true),
    body(`តបតាមកម្មវត្ថុ និងយោងខាងលើ ខ្ញុំសូមគោរពជម្រាបជូន ឯកឧត្តម / លោកជំទាវ មេត្តាជ្រាបថា ${LINE}${LINE}`),
    body(LINE + LINE),
    body("សេចក្ដីដូចបានគោរពជម្រាបជូនខាងលើ សូម ឯកឧត្តម / លោកជំទាវ មេត្តាពិនិត្យ និងជ្រាបជាព័ត៌មាន។"),
    body("សូម ឯកឧត្តម / លោកជំទាវ មេត្តាទទួលនូវការគោរពដ៏ខ្ពង់ខ្ពស់អំពីខ្ញុំ។"),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature(["ប្រធាននាយកដ្ឋាន"]),
    ...recipients(["ដូចខាងលើ", "ឯកសារ-កាលប្បវត្តិ"]),
  ]);

const invitation = (): WorkspaceContent =>
  doc([
    ...motto(),
    ...office([`ក្រសួង${D}`], "លេខ៖ ............"),
    docTitle("លិខិតអញ្ជើញ", { fontSize: 19 }),
    ...addressee("សូមគោរពអញ្ជើញ", `ឯកឧត្តម លោកជំទាវ លោក លោកស្រី ${D}`),
    subject("កម្មវត្ថុ៖", `អញ្ជើញចូលរួម${DD}`, true),
    body(`ក្រសួង${D} នឹងរៀបចំ${DD} នៅថ្ងៃ............ ទី........ ខែ............ ឆ្នាំ.......... វេលាម៉ោង.......... នៅ${DD}។`),
    body(`ក្នុងន័យនេះ ក្រសួង${D} សូមគោរពអញ្ជើញ ឯកឧត្តម លោកជំទាវ លោក លោកស្រី អញ្ជើញចូលរួមក្នុងកម្មវិធីខាងលើ ដោយក្ដីអនុគ្រោះ។ កម្មវិធីលម្អិតមានដូចខាងក្រោម៖`),
    table(
      [["ម៉ោង", "សកម្មភាព"], ["..........", "ចុះឈ្មោះ"], ["..........", "ពិធីបើក"], ["..........", DD], ["..........", "ពិធីបិទ"]],
      { header: true, widths: [1, 3] },
    ),
    body("សូម ឯកឧត្តម លោកជំទាវ លោក លោកស្រី មេត្តាទទួលនូវការគោរពដ៏ខ្ពង់ខ្ពស់អំពីខ្ញុំ។"),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature(["រដ្ឋមន្ត្រី"]),
  ]);

const notice = (): WorkspaceContent =>
  doc([
    ...motto(),
    ...office([`ក្រសួង${D}`], "លេខ៖ ............"),
    docTitle("សេចក្ដីជូនដំណឹង", { fontSize: 19 }),
    ...about(),
    body(`ក្រសួង${D} សូមជូនដំណឹងដល់${DD} មេត្តាជ្រាបថា ${LINE}${LINE}`),
    body(`១. ${LINE}`, { indent: 24, spacingAfter: 0 }),
    body(`២. ${LINE}`, { indent: 24, spacingAfter: 0 }),
    body(`៣. ${LINE}`, { indent: 24 }),
    body(`សម្រាប់ព័ត៌មានបន្ថែម សូមទំនាក់ទំនងតាមលេខទូរស័ព្ទ ${D} ឬអ៊ីមែល ${D}។`),
    body(`ជូនដំណឹងនេះ សូម${DD} ជ្រាបជាព័ត៌មាន និងអនុវត្តតាម។`),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature([DD]),
  ]);

const report = (): WorkspaceContent =>
  doc([
    ...motto(),
    ...office([`ក្រសួង${D}`, `នាយកដ្ឋាន${D}`], "លេខ៖ ............"),
    docTitle("របាយការណ៍", { fontSize: 19 }),
    ...addressee("សូមគោរពជូន", `ឯកឧត្តម ${DD}`),
    subject("កម្មវត្ថុ៖", `របាយការណ៍ស្ដីពី${DD}`),
    subject("យោង៖", LINE, true),
    sub("១. សេចក្ដីផ្ដើម"),
    body(LINE + LINE),
    sub("២. លទ្ធផលការងារ"),
    table(
      [["ល.រ", "សកម្មភាព", "លទ្ធផល", "ផ្សេងៗ"], ["១", "", "", ""], ["២", "", "", ""], ["៣", "", "", ""]],
      { header: true, widths: [0.6, 3, 3, 1.4] },
    ),
    sub("៣. បញ្ហាប្រឈម"),
    body(LINE),
    sub("៤. សំណូមពរ"),
    body(LINE),
    body("សេចក្ដីដូចបានគោរពជម្រាបជូនខាងលើ សូម ឯកឧត្តម មេត្តាពិនិត្យ និងជ្រាបជាព័ត៌មាន។ សូម ឯកឧត្តម មេត្តាទទួលនូវការគោរពដ៏ខ្ពង់ខ្ពស់អំពីខ្ញុំ។", { spacingBefore: 4 }),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature(["ប្រធាននាយកដ្ឋាន"], { gap: 64 }),
  ]);

const minutes = (): WorkspaceContent =>
  doc([
    ...motto(),
    ...office([`ក្រសួង${D}`]),
    docTitle("កំណត់ហេតុ", { fontSize: 19 }),
    moul(`នៃកិច្ចប្រជុំ${DD}`, { fontSize: 15, spacingAfter: 8 }),
    table(
      [
        ["កាលបរិច្ឆេទ", "ថ្ងៃ............ ទី........ ខែ............ ឆ្នាំ.........."],
        ["ម៉ោង", ".......... ដល់ .........."],
        ["ទីកន្លែង", DD],
        ["អធិបតី", DD],
        ["អ្នកកត់ត្រា", DD],
        ["អ្នកចូលរួម", "............ នាក់ (មានបញ្ជីឈ្មោះភ្ជាប់)"],
      ],
      { headerColumn: true, widths: [1, 3] },
    ),
    sub("របៀបវារៈ"),
    body(`១. ${DD}<br>២. ${DD}<br>៣. ${DD}`, { align: "left", indent: 24 }),
    sub("ខ្លឹមសារកិច្ចប្រជុំ"),
    body(LINE + LINE),
    sub("សេចក្ដីសម្រេច និងការងារបន្ត"),
    table(
      [["ល.រ", "ការងារ", "អ្នកទទួលខុសត្រូវ", "ថ្ងៃកំណត់"], ["១", "", "", ""], ["២", "", "", ""], ["៣", "", "", ""]],
      { header: true, widths: [0.6, 3, 2, 1.4] },
    ),
    body("កិច្ចប្រជុំបានបញ្ចប់នៅវេលាម៉ោង.......... នាថ្ងៃដដែល។"),
    signaturesSideBySide(["អ្នកកត់ត្រា", "អធិបតីអង្គប្រជុំ"]),
  ]);

const proposal = (): WorkspaceContent =>
  doc([
    ...motto(),
    ...office([`ក្រសួង${D}`, `នាយកដ្ឋាន${D}`], "លេខ៖ ............"),
    ...addressee("សូមគោរពជូន", `ឯកឧត្តម ${DD}`),
    subject("កម្មវត្ថុ៖", `សំណើសុំ${DD}`),
    subject("យោង៖", LINE, true),
    body(`តបតាមកម្មវត្ថុ និងយោងខាងលើ ខ្ញុំសូមគោរពជម្រាបជូន ឯកឧត្តម មេត្តាជ្រាបថា ${LINE}${LINE}`),
    body(`ដោយយល់ឃើញថា ${LINE} ខ្ញុំសូមស្នើសុំ${DD}`),
    body("អាស្រ័យហេតុនេះ សូម ឯកឧត្តម មេត្តាពិនិត្យ និងសម្រេចដោយក្ដីអនុគ្រោះ។"),
    body("សូម ឯកឧត្តម មេត្តាទទួលនូវការគោរពដ៏ខ្ពង់ខ្ពស់អំពីខ្ញុំ។"),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature([`ប្រធាន${D}`]),
    ...recipients(["ដូចខាងលើ", "ឯកសារ-កាលប្បវត្តិ"]),
  ]);

const application = (): WorkspaceContent =>
  doc([
    ...motto(),
    docTitle(`ពាក្យសុំ${D}`, { fontSize: 19, spacingBefore: 8 }),
    ...addressee("សូមគោរពជូន", `លោក / លោកស្រី ${DD}`),
    body(`ខ្ញុំបាទ / នាងខ្ញុំ ឈ្មោះ${DD} ភេទ.......... ថ្ងៃខែឆ្នាំកំណើត${D}`, { align: "left", spacingAfter: 0 }),
    body(`សញ្ជាតិ.............. មុខរបរ${D} លេខទូរស័ព្ទ${D}`, { align: "left", spacingAfter: 0 }),
    body("ទីលំនៅបច្ចុប្បន្ន ផ្ទះលេខ.......... ផ្លូវ.......... ភូមិ.............. ឃុំ/សង្កាត់.............. ស្រុក/ខណ្ឌ.............. ខេត្ត/រាជធានី..............", { align: "left" }),
    subject("កម្មវត្ថុ៖", `សំណើសុំ${DD}`, true),
    body(`ខ្ញុំបាទ / នាងខ្ញុំ សូមគោរពជម្រាបជូន លោក / លោកស្រី មេត្តាជ្រាបថា ${LINE}${LINE}`),
    body("អាស្រ័យហេតុនេះ សូម លោក / លោកស្រី មេត្តាពិនិត្យ និងសម្រេចដោយក្ដីអនុគ្រោះ។"),
    body("សូម លោក / លោកស្រី មេត្តាទទួលនូវការគោរពដ៏ខ្ពង់ខ្ពស់ពីខ្ញុំបាទ / នាងខ្ញុំ។"),
    ...dates(),
    ...signature(["ហត្ថលេខាសាមីខ្លួន"]),
  ]);

const pressRelease = (): WorkspaceContent =>
  doc([
    ...motto(),
    ...office([`ក្រសួង${D}`]),
    docTitle("សេចក្ដីប្រកាសព័ត៌មាន", { fontSize: 19 }),
    ...about(),
    body(`<b>រាជធានីភ្នំពេញ៖</b> នៅថ្ងៃ............ ទី........ ខែ............ ឆ្នាំ.......... ក្រសួង${D} បាន${LINE}${LINE}`),
    body(LINE + LINE),
    body(`«${LINE}» ${D} បានមានប្រសាសន៍។`),
    body(LINE + LINE),
    body(`<b>ព័ត៌មានបន្ថែម សូមទំនាក់ទំនង៖</b> ${D} ទូរស័ព្ទ ${D} អ៊ីមែល ${D}`, { align: "left", spacingBefore: 6 }),
    solarDate("រាជធានីភ្នំពេញ"),
    moul(`ក្រសួង${D}`, { indent: 270, fontSize: 15 }),
  ]);

/* ───────────────────────── Agreements ───────────────────────── */

const party = (label: string) =>
  body(
    `<b>${label}៖</b> ឈ្មោះ${DD} ភេទ.......... ថ្ងៃខែឆ្នាំកំណើត${D} សញ្ជាតិ.............. កាន់អត្តសញ្ញាណប័ណ្ណលេខ${D} អាសយដ្ឋាន${LINE} តទៅនេះហៅថា «${label}»។`,
    { indent: 24 },
  );

const contract = (): WorkspaceContent =>
  doc(
    [
      ...motto(),
      docTitle(`កិច្ចសន្យា${D}`, { fontSize: 19, spacingBefore: 6 }),
      body(`កិច្ចសន្យានេះធ្វើឡើងនៅ${D} ថ្ងៃទី........ ខែ............ ឆ្នាំ.......... រវាង៖`, { align: "left", spacingBefore: 6 }),
      party("ភាគី ក"),
      party("ភាគី ខ"),
      body("ភាគីទាំងពីរបានព្រមព្រៀងគ្នាលើលក្ខខណ្ឌដូចខាងក្រោម៖"),
      article("ប្រការ ១.- កម្មវត្ថុនៃកិច្ចសន្យា៖", LINE + LINE),
      article("ប្រការ ២.- រយៈពេលនៃកិច្ចសន្យា៖", "កិច្ចសន្យានេះមានរយៈពេល.......... គិតចាប់ពីថ្ងៃទី........ ខែ............ ឆ្នាំ.......... ដល់ថ្ងៃទី........ ខែ............ ឆ្នាំ..........។"),
      article("ប្រការ ៣.- តម្លៃ និងការទូទាត់៖", `ភាគី ខ យល់ព្រមទូទាត់ជូនភាគី ក នូវទឹកប្រាក់ចំនួន${D} (ជាអក្សរ${DD}) តាមរបៀប${D}។`),
      article("ប្រការ ៤.- កាតព្វកិច្ចរបស់ភាគី ក៖", LINE + LINE),
      article("ប្រការ ៥.- កាតព្វកិច្ចរបស់ភាគី ខ៖", LINE + LINE),
    ],
    [
      article("ប្រការ ៦.- ការបញ្ចប់កិច្ចសន្យា៖", "កិច្ចសន្យានេះអាចត្រូវបញ្ចប់មុនកាលកំណត់ ដោយមានការព្រមព្រៀងជាលាយលក្ខណ៍អក្សររបស់ភាគីទាំងពីរ ឬក្នុងករណីភាគីណាមួយបំពានលើលក្ខខណ្ឌនៃកិច្ចសន្យានេះ។"),
      article("ប្រការ ៧.- ការដោះស្រាយវិវាទ៖", "ក្នុងករណីមានវិវាទកើតឡើង ភាគីទាំងពីរត្រូវដោះស្រាយដោយការចរចាដោយសន្តិវិធីជាមុនសិន។ ប្រសិនបើការចរចាមិនទទួលបានលទ្ធផល វិវាទនឹងត្រូវដោះស្រាយតាមច្បាប់ជាធរមាននៃព្រះរាជាណាចក្រកម្ពុជា។"),
      article("ប្រការ ៨.- អវសានប្បញ្ញត្តិ៖", "កិច្ចសន្យានេះធ្វើឡើងជាពីរច្បាប់ដើម មានតម្លៃគតិយុត្តស្មើគ្នា ដោយភាគីនីមួយៗរក្សាទុកមួយច្បាប់។ កិច្ចសន្យានេះមានប្រសិទ្ធភាពចាប់ពីថ្ងៃចុះហត្ថលេខាតទៅ។"),
      body(`ធ្វើនៅ${D} ថ្ងៃទី........ ខែ............ ឆ្នាំ..........`, { indent: 270, align: "center", fontSize: 14, spacingBefore: 10 }),
      signaturesSideBySide(["ភាគី ក", "ភាគី ខ"], "(ហត្ថលេខា និងស្នាមមេដៃ)"),
      signaturesSideBySide(["សាក្សីទី ១", "សាក្សីទី ២"], "(ហត្ថលេខា និងស្នាមមេដៃ)"),
    ],
  );

/* ───────────────────────── Heritage texts ───────────────────────── */

/** Facts about the original: a two-column table with the labels shaded. */
const facts = (rows: [string, string][]) => table(rows, { headerColumn: true, widths: [1.3, 3] });

const palmLeaf = (): WorkspaceContent =>
  doc([
    docTitle("ការចម្លងសាស្ត្រាស្លឹករឹត", { fontSize: 20 }),
    moul(DD, { fontSize: 16, spacingAfter: 8 }),
    facts([
      ["ចំណងជើងសាស្ត្រា", DD],
      ["កន្លែងរក្សាទុក", `វត្ត / បណ្ណាល័យ ${D}`],
      ["លេខសម្គាល់", D],
      ["ចំនួនសន្លឹក", D],
      ["អក្សរ", `អក្សរជ្រៀង / អក្សរមូល / ${D}`],
      ["ភាសា", `ខ្មែរ / បាលី / ${D}`],
      ["អ្នកចម្លង និងកាលបរិច្ឆេទ", DD],
    ]),
    sub("សន្លឹកទី .......... (មុខ ..........)"),
    table(
      [
        ["បន្ទាត់", "តាមច្បាប់ដើម", "តាមអក្ខរាវិរុទ្ធបច្ចុប្បន្ន", "ការពន្យល់"],
        ["១", "", "", ""], ["២", "", "", ""], ["៣", "", "", ""], ["៤", "", "", ""], ["៥", "", "", ""],
      ],
      { header: true, widths: [0.7, 3, 3, 2.3] },
    ),
    sub("កំណត់សម្គាល់"),
    body(`ស្ថានភាពសន្លឹក ពាក្យដែលអានមិនច្បាស់ និងព័ត៌មានផ្សេងៗ៖ ${LINE}`),
  ]);

const kraing = (): WorkspaceContent =>
  doc([
    docTitle("ការចម្លងក្រាំង", { fontSize: 20 }),
    moul(DD, { fontSize: 16, spacingAfter: 8 }),
    facts([
      ["ចំណងជើង", DD],
      ["ប្រភេទ", "ក្រាំងស (សរសេរដោយទឹកខ្មៅ) / ក្រាំងខ្មៅ (សរសេរដោយដីស)"],
      ["ចំនួនផ្ទាំង", D],
      ["ទំហំ", "............ × ............ សង់ទីម៉ែត្រ"],
      ["អក្សរ និងភាសា", DD],
      ["កន្លែងរក្សាទុក", DD],
      ["អ្នកចម្លង និងកាលបរិច្ឆេទ", DD],
    ]),
    sub("ផ្ទាំងទី ១"),
    body(LINE + LINE),
    note(`[រូបគំនូរ៖ ${DD}]`),
    sub("ផ្ទាំងទី ២"),
    body(LINE + LINE),
    sub("ការពន្យល់ និងកំណត់សម្គាល់"),
    body(LINE),
  ]);

const inscription = (): WorkspaceContent =>
  doc([
    docTitle("សិលាចារឹក K. ..........", { fontSize: 20 }),
    moul(DD, { fontSize: 16, spacingAfter: 8 }),
    facts([
      ["លេខបញ្ជី", "K. .........."],
      ["ទីតាំងរកឃើញ", DD],
      ["កន្លែងរក្សាទុកបច្ចុប្បន្ន", DD],
      ["កាលបរិច្ឆេទ", "ម.ស. .......... (គ.ស. ..........)"],
      ["ភាសា", "ខ្មែរបុរាណ / សំស្ក្រឹត"],
      ["សម្ភារៈ និងទំហំ", DD],
      ["ចំនួនបន្ទាត់", D],
    ]),
    sub("អត្ថបទចម្លងតាមបន្ទាត់"),
    body(["១", "២", "៣", "៤", "៥"].map((n) => `(${n}) ${DD}${D}`).join("<br>"), { align: "left", fontFamily: SERIF }),
    sub("ប្រែជាភាសាខ្មែរបច្ចុប្បន្ន"),
    body(LINE + LINE),
    sub("ការពន្យល់"),
    body(LINE),
    sub("ឯកសារយោង"),
    body(`- ${DD}<br>- ${DD}`, { align: "left", fontSize: 14 }),
  ]);

const chronicle = (): WorkspaceContent =>
  doc([
    docTitle(`ពង្សាវតារ${D}`, { fontSize: 20 }),
    moul("ភាគ ..........", { fontSize: 15, spacingAfter: 4 }),
    body(`<b>ប្រភព៖</b> ${DD}<br><b>អ្នករៀបរៀង៖</b> ${DD}`, { align: "center", fontSize: 14 }),
    sub("សេចក្ដីផ្ដើម"),
    body(LINE + LINE, { fontFamily: SERIF }),
    sub(`រជ្ជកាលព្រះបាទ${D}`),
    note("ម.ស. .......... – .......... (គ.ស. .......... – ..........)"),
    body(LINE + LINE, { fontFamily: SERIF }),
    sub(`រជ្ជកាលព្រះបាទ${D}`),
    note("ម.ស. .......... – .......... (គ.ស. .......... – ..........)"),
    body(LINE + LINE, { fontFamily: SERIF }),
    sub("កំណត់សម្គាល់"),
    note(`[១] ${DD}<br>[២] ${DD}`),
  ]);

const stanza = () => body(`${D} ${D}<br>${D} ${D}<br>${D} ${D}<br>${D} ${D}`, { align: "center", fontFamily: SERIF, lineHeight: 2, spacingAfter: 10 });

const didacticVerse = (): WorkspaceContent =>
  doc([
    docTitle(`ច្បាប់${D}`, { fontSize: 22 }),
    note(`និពន្ធដោយ ${D} · បទ${D}`, { align: "center", spacingAfter: 10 }),
    stanza(),
    stanza(),
    stanza(),
    sub("ន័យសង្ខេប"),
    body(LINE + LINE),
    sub("ពាក្យពិបាក"),
    table([["ពាក្យ", "ន័យ"], ["", ""], ["", ""], ["", ""]], { header: true, widths: [1, 3] }),
  ]);

/* ───────────────────────── Publishing ───────────────────────── */

const prose = (html: string) => body(html, { fontFamily: SERIF, fontSize: 15.5, lineHeight: 1.95, align: "justify", spacingAfter: 8 });

const bookChapter = (): WorkspaceContent =>
  doc([
    moul("ជំពូកទី ..........", { fontSize: 16, spacingBefore: 60 }),
    docTitle(DD, { fontSize: 24, spacingAfter: 6 }),
    note(`«${DD}${DD}»`, { align: "center", fontFamily: SERIF, italic: true, spacingAfter: 20 }),
    prose(LINE + LINE + LINE),
    prose(LINE + LINE),
    sub(`១. ${DD}`, { fontFamily: SERIF }),
    prose(LINE + LINE + LINE),
    sub(`២. ${DD}`, { fontFamily: SERIF }),
    prose(LINE + LINE),
    note(`[១] ${DD}${D}`, { spacingBefore: 12 }),
  ]);

const lesson = (): WorkspaceContent =>
  doc([
    moul("មេរៀនទី ..........", { fontSize: 15 }),
    docTitle(DD, { fontSize: 22, spacingAfter: 8 }),
    sub("វត្ថុបំណង"),
    bullet(`សិស្សអាច${DD}`),
    bullet(`សិស្សអាច${DD}`),
    bullet(`សិស្សអាច${DD}`),
    sub("ខ្លឹមសារមេរៀន"),
    body(LINE + LINE + LINE),
    body(LINE + LINE),
    table([["ពាក្យគន្លឹះ", "អត្ថន័យ"], ["", ""], ["", ""], ["", ""]], { header: true, widths: [1, 2.5] }),
    sub("សំណួរ និងលំហាត់"),
    body(`១. ${LINE}<br>២. ${LINE}<br>៣. ${LINE}`, { align: "left" }),
    sub("សេចក្ដីសង្ខេប"),
    body(LINE + LINE),
  ]);

const newspaper = (): WorkspaceContent =>
  doc([
    note(`<b>កាសែត${D}</b> · លេខ.......... · ថ្ងៃ............ ទី........ ខែ............ ឆ្នាំ..........`, { color: "#57534E" }),
    note("<b>សង្គម</b>", { color: "#B42318", spacingBefore: 8 }),
    block("title", `ចំណងជើងអត្ថបទ${DD}`, { fontFamily: KANTUMRUY, fontSize: 27, fontWeight: 700, lineHeight: 1.45, align: "left", spacingAfter: 6 }),
    body(`<b>${LINE}</b>`, { fontSize: 16, align: "left" }),
    note(`ដោយ ${D} · រាជធានីភ្នំពេញ`, { color: "#57534E", spacingAfter: 10 }),
    body(LINE + LINE + LINE),
    body(LINE + LINE),
    body(`«${LINE}» ${D} បានថ្លែង។`),
    body(LINE + LINE + LINE),
    note(`រូបថត៖ ${DD}`, { color: "#57534E" }),
  ]);

/** A magazine spread on a canvas page (free layout): every piece placed like on a slide. */
const magazine = (): WorkspaceContent => {
  const m = 0.0952; // the 20 mm margin, as a fraction of A4's width
  const w = 1 - 2 * m;
  const col = (w - 0.03) / 2;
  const placed = <T extends { frame?: unknown }>(b: T, frame: [number, number, number, number]) => ({ ...b, frame });
  return {
    paper: { ...A4, style: "modern-corporate" },
    pages: [
      page(
        0,
        [
          placed(note(`<b>ទស្សនាវដ្ដី${D}</b> · លេខ..........`, { color: "#57534E" }), [m, 0.055, w, 0.025]),
          placed(docTitle(`ចំណងជើងអត្ថបទពិសេស`, { fontFamily: KANTUMRUY, fontSize: 30, align: "left" }), [m, 0.09, w, 0.06]),
          placed(body(`<b>${LINE}</b>`, { fontSize: 16, align: "left" }), [m, 0.165, w, 0.05]),
          placed(note(`រូបភាព៖ ${DD}`, { color: "#57534E" }), [m, 0.535, w, 0.025]),
          placed(prose(LINE + LINE + LINE + LINE), [m, 0.575, col, 0.3]),
          placed(prose(LINE + LINE + LINE + LINE), [m + col + 0.03, 0.575, col, 0.3]),
          placed(note("ទំព័រ ..........", { align: "right", color: "#57534E" }), [m, 0.94, w, 0.02]),
        ],
        [{ id: `s${newBlockId()}`, kind: "rect", box: [m, 0.235, w, 0.29], stroke: "#B8B0A0", fill: "#EDE8DC", strokeWidth: 1 }],
      ),
    ],
  };
};

/* ───────────────────────── New researched Khmer styles & document types ───────────────────────── */

/** Bilingual ornate ministry notice inspired by official Cambodian framed records. */
const bilingualOfficial = (): WorkspaceContent =>
  styledDoc("ministry-kbach", [
    bilingualMinistryHeader(
      `ក្រសួង${D}`,
      `MINISTRY OF ${D}`,
      `អគ្គនាយកដ្ឋាន${D}`,
      `GENERAL DEPARTMENT OF ${D}`,
    ),
    body(`លេខ / Nº: ....................`, { align: "left", fontSize: 13.5, color: "#14532D", spacingAfter: 2 }),
    docTitle("លិខិតបញ្ជាក់ផ្លូវការ", { fontSize: 20, color: "#1E3A8A", spacingBefore: 2 }),
    moul(`ប្រភេទ / Category: ${D}`, { fontSize: 13.5, color: "#14532D", spacingAfter: 8 }),
    body(`<b>ឈ្មោះអង្គភាព / សហគ្រាស៖</b> ${DD}`, { fontSize: 14, spacingAfter: 2 }),
    body(`<b>លេខសម្គាល់ចុះបញ្ជី៖</b> ${D}    <b>កាលបរិច្ឆេទ៖</b> ថ្ងៃទី...... ខែ.......... ឆ្នាំ........`, { fontSize: 14, spacingAfter: 2 }),
    body(`<b>សកម្មភាពចម្បង៖</b> ${DD}`, { fontSize: 14, spacingAfter: 2 }),
    body(`<b>អាសយដ្ឋាន៖</b> ${LINE}`, { fontSize: 14, spacingAfter: 2 }),
    body(`<b>អ្នកតំណាងស្របច្បាប់៖</b> ${D}    <b>សញ្ជាតិ៖</b> ខ្មែរ`, { fontSize: 14, spacingAfter: 8 }),
    moul("OFFICIAL REGISTRY NOTICE", { fontFamily: KANTUMRUY, fontSize: 15, color: "#1E3A8A", spacingBefore: 4, spacingAfter: 4 }),
    body(`<b>Enterprise / Entity Name:</b> ${DD}`, { fontSize: 13.5, spacingAfter: 2 }),
    body(`<b>Registration Nº:</b> ${D}    <b>Under Authority:</b> ${D}`, { fontSize: 13.5, spacingAfter: 2 }),
    body(`<b>Primary Activity:</b> ${DD}`, { fontSize: 13.5, spacingAfter: 2 }),
    body(`<b>Registered Address:</b> ${LINE}`, { fontSize: 13.5, spacingAfter: 10 }),
    table(
      [
        [
          `<b>ចំណាំ / Reference</b><br>SN: ......................`,
          `<span style="color: rgb(30, 58, 138)"><b>ប្រធានស្ថាប័ន / Director</b></span><br><br><span style="color: rgb(153, 27, 27)">[ ត្រា និងហត្ថលេខា ]</span>`,
          `រាជធានីភ្នំពេញ ថ្ងៃទី...... ខែ.......... ឆ្នាំ......<br>Phnom Penh, ....../....../20....`,
        ],
      ],
      { borderless: true, widths: [1.8, 2.2, 2.2], style: { align: "center", fontSize: 12.5, spacingBefore: 6 } },
    ),
    note(`<b>បញ្ជាក់៖</b> លិខិតនេះត្រូវដាក់តាំង ឬរក្សាទុកនៅទីតាំងប្រតិបត្តិការ។ / Note: Keep this official notice on file at the premises.`, { color: "#57534E", spacingBefore: 6 }),
  ]);

/** Landscape Royal Angkor Gold commendation letter (no restricted identity terms). */
const commendation = (): WorkspaceContent =>
  landscapeDoc("royal-gold", [
    ...motto().map((b) => ({ ...b, style: { ...b.style, color: "#9A6B12" } })),
    moul(`ស្ថាប័ន / អង្គភាព ${DD}`, { fontSize: 15, color: "#78350F", spacingAfter: 2 }),
    docTitle("លិខិតសរសើរ", { fontSize: 27, color: "#9A6B12", spacingBefore: 4, spacingAfter: 0 }),
    moul("LETTER OF COMMENDATION", { fontFamily: KANTUMRUY, fontSize: 13.5, color: "#78350F", spacingAfter: 8 }),
    body(`សូមគោរពជូន / Proudly presented to`, { align: "center", fontFamily: SIEMREAP, fontSize: 14, spacingAfter: 2 }),
    docTitle(DD, { fontSize: 22, color: "#231F18", spacingBefore: 2, spacingAfter: 6 }),
    body(`ចំពោះស្នាដៃដ៏ឆ្នើម និងការខិតខំប្រឹងប្រែងក្នុង${LINE}`, { align: "center", fontFamily: SIEMREAP, fontSize: 15, spacingAfter: 2 }),
    body(`For exemplary dedication and outstanding contribution to ${DD}.`, { align: "center", fontFamily: SIEMREAP, fontSize: 13.5, color: "#57534E", spacingAfter: 10 }),
    table(
      [
        [
          `រាជធានីភ្នំពេញ ថ្ងៃទី........ ខែ............ ឆ្នាំ........<br>Date: ........ / ........ / 20....`,
          `<b>ប្រធានស្ថាប័ន / Director</b><br><br><br>${D}`,
        ],
      ],
      { borderless: true, widths: [1, 1], style: { align: "center", fontFamily: SIEMREAP, fontSize: 13.5, spacingBefore: 8 } },
    ),
  ]);

/** Ceremonial crimson & gold Khmer wedding invitation. */
const weddingInvitation = (): WorkspaceContent =>
  styledDoc("ceremonial-crimson", [
    moul("សិរីមង្គលអាពាហ៍ពិពាហ៍", { fontSize: 22, color: "#8B1E1E", spacingAfter: 2 }),
    body("❧❀☙", { align: "center", fontSize: 15, color: "#B4861C", lineHeight: 1.2, spacingAfter: 6 }),
    table(
      [
        [`<b>មាតាបិតាខាងប្រុស</b><br>លោក ${D}<br>លោកស្រី ${D}`, `<b>មាតាបិតាខាងស្រី</b><br>លោក ${D}<br>លោកស្រី ${D}`],
      ],
      { borderless: true, widths: [1, 1], style: { align: "center", fontFamily: SIEMREAP, fontSize: 14, spacingAfter: 6 } },
    ),
    moul("មានកិត្តិយសសូមគោរពអញ្ជើញ", { fontSize: 16, color: "#8B1E1E", spacingAfter: 4 }),
    body(`ឯកឧត្តម លោកជំទាវ អ្នកឧកញ៉ា លោក លោកស្រី អ្នកនាងកញ្ញា អញ្ជើញចូលរួមជាអធិបតី និងជាភ្ញៀវកិត្តិយស ក្នុងពិធីមង្គលការកូនប្រុស កូនស្រីរបស់យើងខ្ញុំ៖`, { align: "center", fontFamily: SIEMREAP, fontSize: 14.5, spacingAfter: 6 }),
    table(
      [
        [
          `<span style="color: rgb(139, 30, 30)"><b>កូនប្រុសនាម</b></span><br>${D}`,
          `<span style="color: rgb(180, 134, 28)"><b>ជាគូនឹង</b></span>`,
          `<span style="color: rgb(139, 30, 30)"><b>កូនស្រីនាម</b></span><br>${D}`,
        ],
      ],
      { borderless: true, widths: [2, 0.8, 2], style: { align: "center", fontFamily: MOUL, fontSize: 14, spacingAfter: 8 } },
    ),
    body(`ដែលនឹងប្រព្រឹត្តទៅនៅថ្ងៃ............ ទី........ ខែ............ ឆ្នាំ.......... វេលាម៉ោង.......... នៅគេហដ្ឋាន / មជ្ឈមណ្ឌល${DD}។`, { align: "center", fontFamily: SIEMREAP, fontSize: 14.5 }),
    table(
      [["ម៉ោង", "កម្មវិធីពិធី"], ["០៧:០០ ព្រឹក", "ពិធីហែជំនូន និងកាត់សក់បង្កក់សិរី"], ["១១:៣០ ថ្ងៃត្រង់", "ពិធីសំពះផ្ទឹម និងបង្វិលពពិល"], ["០៥:០០ ល្ងាច", "ទទួលភ្ញៀវពិសាភោជនាហារ"]],
      { header: true, widths: [1.3, 3], style: { fontFamily: SIEMREAP, fontSize: 13.5 } },
    ),
    body("វត្តមានរបស់ភ្ញៀវកិត្តិយស ជាកិត្តិយសដ៏ឧត្តុង្គឧត្តមសម្រាប់គ្រួសារយើងខ្ញុំ។", { align: "center", fontFamily: SIEMREAP, fontSize: 13.5, color: "#8B1E1E", spacingBefore: 4 }),
  ]);

/** Modern Enterprise commercial invoice in Kantumruy Pro. */
const invoice = (): WorkspaceContent =>
  styledDoc("modern-corporate", [
    table(
      [
        [
          `<span style="color: rgb(180, 83, 9)"><b>ក្រុមហ៊ុន ${D}</b></span><br>អាសយដ្ឋាន៖ ${DD}<br>លេខអត្តសញ្ញាណកម្មអាករ (TIN): ${D}`,
          `<span style="color: rgb(17, 24, 39)"><b>វិក្កយបត្រ / INVOICE</b></span><br>លេខ៖ INV-............<br>កាលបរិច្ឆេទ៖ ....../....../20....`,
        ],
      ],
      { borderless: true, widths: [1.4, 1], style: { fontFamily: KANTUMRUY, fontSize: 13.5, spacingAfter: 10 } },
    ),
    body(`<b>ជូនចំពោះ / Bill To:</b> ${DD}   |   <b>ទូរស័ព្ទ៖</b> ${D}`, { fontFamily: KANTUMRUY, fontSize: 14, spacingAfter: 8 }),
    table(
      [
        ["ល.រ", "បរិយាយទំនិញ / សេវាកម្ម", "ចំនួន", "តម្លៃរាយ", "តម្លៃសរុប"],
        ["១", DD, "......", "......", "......"],
        ["២", DD, "......", "......", "......"],
        ["៣", DD, "......", "......", "......"],
        [{ html: "<b>សរុបរង (Subtotal)</b>", colspan: 4, header: true }, { html: "", covered: true }, { html: "", covered: true }, { html: "", covered: true }, "............"],
        [{ html: "<b>អាករលើតម្លៃបន្ថែម ១០% (VAT)</b>", colspan: 4 }, { html: "", covered: true }, { html: "", covered: true }, { html: "", covered: true }, "............"],
        [{ html: "<b>ទឹកប្រាក់សរុប (Total)</b>", colspan: 4, header: true }, { html: "", covered: true }, { html: "", covered: true }, { html: "", covered: true }, "<b>............</b>"],
      ],
      { header: true, widths: [0.5, 2.8, 0.8, 1.1, 1.2], style: { fontFamily: KANTUMRUY, fontSize: 13.5 } },
    ),
    note(`<b>លក្ខខណ្ឌទូទាត់៖</b> សូមទូទាត់តាមគណនីធនាគារ ${DD} ក្នុងរយៈពេល ...... ថ្ងៃ។`, { fontFamily: KANTUMRUY, color: "#475569", spacingBefore: 4 }),
    signaturesSideBySide(["អ្នកទិញ / Customer", "អ្នកលក់ / Authorized Signatory"]),
  ]);

/** Power of attorney / Letter of authorization. */
const authorization = (): WorkspaceContent =>
  styledDoc("official-state", [
    ...motto(),
    docTitle("លិខិតប្រគល់សិទ្ធិ", { fontSize: 20, spacingBefore: 6 }),
    body(`ខ្ញុំបាទ / នាងខ្ញុំ ឈ្មោះ${DD} ភេទ.......... កើតថ្ងៃទី........ ខែ............ ឆ្នាំ.......... កាន់អត្តសញ្ញាណប័ណ្ណលេខ${D} ទីលំនៅបច្ចុប្បន្ន${LINE} តទៅនេះហៅថា «អ្នកប្រគល់សិទ្ធិ»។`, { spacingBefore: 6 }),
    moul("សូមប្រគល់សិទ្ធិជូន", { fontSize: 15, spacingBefore: 4, spacingAfter: 4 }),
    body(`ឈ្មោះ${DD} ភេទ.......... កើតថ្ងៃទី........ ខែ............ ឆ្នាំ.......... កាន់អត្តសញ្ញាណប័ណ្ណលេខ${D} ទីលំនៅបច្ចុប្បន្ន${LINE} តទៅនេះហៅថា «អ្នកទទួលសិទ្ធិ»។`),
    sub("វិសាលភាពនៃការប្រគល់សិទ្ធិ៖"),
    body(`ដើម្បីតំណាងឱ្យខ្ញុំបាទ / នាងខ្ញុំ ក្នុងការបំពេញបែបបទ និងកិច្ចការដូចខាងក្រោម៖ ${LINE}${LINE}`),
    body(`លិខិតប្រគល់សិទ្ធិនេះមានសុពលភាពគិតចាប់ពីថ្ងៃទី........ ខែ............ ឆ្នាំ.......... រហូតដល់ថ្ងៃទី........ ខែ............ ឆ្នាំ..........។`),
    body("ខ្ញុំបាទ / នាងខ្ញុំ សូមទទួលខុសត្រូវចំពោះមុខច្បាប់នូវរាល់សកម្មភាពដែលអ្នកទទួលសិទ្ធិបានអនុវត្តស្របតាមខ្លឹមសារខាងលើ។"),
    ...dates("រាជធានីភ្នំពេញ"),
    signaturesSideBySide(["អ្នកទទួលសិទ្ធិ", "អ្នកប្រគល់សិទ្ធិ"], "(ហត្ថលេខា និងស្នាមមេដៃ)"),
  ]);

/** Academic thesis cover & Khmer abstract sheet. */
const thesis = (): WorkspaceContent =>
  styledDoc("academic-editorial", [
    moul("ព្រះរាជាណាចក្រកម្ពុជា", { fontFamily: SERIF, fontWeight: 700, fontSize: 16, color: "#78350F" }),
    moul("ជាតិ សាសនា ព្រះមហាក្សត្រ", { fontFamily: SERIF, fontWeight: 700, fontSize: 15, color: "#78350F", spacingAfter: 6 }),
    moul(`សាកលវិទ្យាល័យ ${DD}`, { fontFamily: SERIF, fontWeight: 700, fontSize: 16 }),
    moul(`មហាវិទ្យាល័យ ${DD}`, { fontFamily: SERIF, fontSize: 14.5, spacingAfter: 14 }),
    docTitle("សារណាបញ្ចប់ការសិក្សា", { fontFamily: SERIF, fontSize: 22, color: "#78350F" }),
    moul(`ប្រធានបទ៖ «${DD}${D}»`, { fontFamily: SERIF, fontSize: 16, spacingAfter: 12 }),
    table(
      [
        ["រៀបរៀងដោយនិស្សិត", DD],
        ["សាស្ត្រាចារ្យដឹកនាំ", DD],
        ["ជំនាញ / ជំនាន់", `${D} · ជំនាន់ទី ......`],
        ["ឆ្នាំសិក្សា", "២០២... – ២០២..."],
      ],
      { headerColumn: true, widths: [1.5, 2.5], style: { fontFamily: HANUMAN, fontSize: 14 } },
    ),
    sub("មូលន័យសង្ខេប (Abstract)", { fontFamily: SERIF, color: "#78350F", spacingBefore: 10 }),
    body(LINE + LINE + LINE, { fontFamily: HANUMAN, align: "justify", lineHeight: 1.9 }),
    body(`<b>ពាក្យគន្លឹះ៖</b> ${D} · ${D} · ${D}`, { fontFamily: HANUMAN, fontSize: 13.5, color: "#57534E" }),
  ]);

const blank = (): WorkspaceContent => doc([body("", { align: "left" })]);

/** Wrap a template builder so its document carries its researched Khmer style preset. */
const withStyle = (style: DocStyleId, build: () => WorkspaceContent): (() => WorkspaceContent) =>
  () => applyDocStyle(build(), style);

/* ───────────────────────── The catalog ───────────────────────── */

export const TEMPLATES: DocTemplate[] = [
  { id: "blank", category: "blank", style: "official-state", name: { km: "ឯកសារទទេ", en: "Blank document" }, desc: { km: "ទំព័រ A4 ទទេ សម្រាប់សរសេរដោយសេរី", en: "An empty A4 page to write freely" }, build: blank },

  { id: "law", category: "legal", style: "official-state", name: { km: "ច្បាប់", en: "Law" }, desc: { km: "ជំពូក មាត្រា អវសានប្បញ្ញត្តិ និងការអនុម័តរបស់រដ្ឋសភា", en: "Chapters, articles, final provisions and adoption by the National Assembly" }, build: law },
  { id: "royal-decree", category: "legal", style: "royal-gold", name: { km: "ព្រះរាជក្រឹត្យ", en: "Royal decree" }, desc: { km: "លេខ នស/រកត «បានទតព្រះនេត្រលើ…» «សម្រេច» និងមាត្រា", en: "NS/RKT number, grounds, “decides” and articles" }, build: withStyle("royal-gold", royalDecree) },
  { id: "sub-decree", category: "legal", style: "official-state", name: { km: "អនុក្រឹត្យ", en: "Sub-decree" }, desc: { km: "របស់រាជរដ្ឋាភិបាល៖ «បានឃើញ…» មាត្រា និងកន្លែងទទួល", en: "Royal Government: grounds, articles and copies to" }, build: subDecree },
  { id: "prakas", category: "legal", style: "official-state", name: { km: "ប្រកាស", en: "Prakas" }, desc: { km: "ប្រកាសរបស់រដ្ឋមន្ត្រី ជាប្រការ", en: "A minister’s regulation, in clauses" }, build: prakas },
  { id: "decision", category: "legal", style: "official-state", name: { km: "សេចក្ដីសម្រេច", en: "Decision" }, desc: { km: "សេចក្ដីសម្រេចរបស់ស្ថាប័ន ជាប្រការ", en: "An institution’s decision, in clauses" }, build: decision },
  { id: "circular", category: "legal", style: "official-state", name: { km: "សារាចរ", en: "Circular" }, desc: { km: "ការណែនាំជាចំណុចៗ ឱ្យអង្គភាពអនុវត្ត", en: "Numbered instructions for offices to follow" }, build: circular },
  { id: "deika", category: "legal", style: "official-state", name: { km: "ដីកា", en: "Deika (provincial order)" }, desc: { km: "ដីការបស់អភិបាលខេត្ត ឬរាជធានី", en: "An order of a provincial or capital governor" }, build: deika },

  { id: "bilingual-official", category: "office", style: "ministry-kbach", name: { km: "លិខិតបញ្ជាក់ផ្លូវការទ្វេភាសា", en: "Bilingual official notice" }, desc: { km: "ស៊ុមក្បាច់ក្រសួង ក្បាលទ្វេភាសា ព័ត៌មានសហគ្រាស ត្រា និងកាលបរិច្ឆេទ", en: "Emerald Kbach frame, bilingual ministry header, fields, seal and date" }, build: bilingualOfficial },
  { id: "commendation", category: "office", style: "royal-gold", name: { km: "លិខិតសរសើរ", en: "Letter of commendation" }, desc: { km: "ស៊ុមក្បាច់មាសផ្តេក កិត្តិយស អ្នកទទួល និងត្រាអង្គភាព", en: "Landscape gold Kbach honour frame, bilingual heading and signatory block" }, build: commendation },
  { id: "official-letter", category: "office", style: "official-state", name: { km: "លិខិតរដ្ឋបាល", en: "Official letter" }, desc: { km: "សូមគោរពជូន កម្មវត្ថុ យោង ខ្លឹមសារ និងហត្ថលេខា", en: "Addressee, subject, reference, body and signature" }, build: officialLetter },
  { id: "invitation", category: "office", style: "royal-gold", name: { km: "លិខិតអញ្ជើញ", en: "Invitation" }, desc: { km: "អញ្ជើញចូលរួមកម្មវិធី ព្រមទាំងតារាងកម្មវិធី", en: "An invitation with the event’s programme" }, build: withStyle("royal-gold", invitation) },
  { id: "wedding-invitation", category: "ceremony", style: "ceremonial-crimson", name: { km: "លិខិតអញ្ជើញអាពាហ៍ពិពាហ៍", en: "Wedding invitation" }, desc: { km: "ស៊ុមក្បាច់ក្រហម-មាស មាតាបិតា គូស្វាមីភរិយា និងកម្មវិធីពិធី", en: "Crimson-gold Kbach frame, parents, couple names and ceremony schedule" }, build: weddingInvitation },
  { id: "notice", category: "office", style: "official-state", name: { km: "សេចក្ដីជូនដំណឹង", en: "Notice" }, desc: { km: "ជូនដំណឹងជាចំណុចៗ និងព័ត៌មានទំនាក់ទំនង", en: "An announcement in points, with contacts" }, build: notice },
  { id: "report", category: "office", style: "modern-corporate", name: { km: "របាយការណ៍", en: "Report" }, desc: { km: "សេចក្ដីផ្ដើម លទ្ធផលការងារ (តារាង) បញ្ហា និងសំណូមពរ", en: "Introduction, results table, challenges and requests" }, build: withStyle("modern-corporate", report) },
  { id: "minutes", category: "office", style: "official-state", name: { km: "កំណត់ហេតុប្រជុំ", en: "Meeting minutes" }, desc: { km: "ព័ត៌មានកិច្ចប្រជុំ របៀបវារៈ សេចក្ដីសម្រេច និងការងារបន្ត", en: "Meeting details, agenda, decisions and follow-up" }, build: minutes },
  { id: "proposal", category: "office", style: "official-state", name: { km: "សំណើ", en: "Request to a superior" }, desc: { km: "សំណើសុំការសម្រេចពីថ្នាក់ដឹកនាំ", en: "Asking a superior to decide on something" }, build: proposal },
  { id: "application", category: "office", style: "official-state", name: { km: "ពាក្យសុំ", en: "Application" }, desc: { km: "ពាក្យសុំរបស់បុគ្គល ព្រមព័ត៌មានផ្ទាល់ខ្លួន", en: "A personal application with the applicant’s details" }, build: application },
  { id: "press-release", category: "office", style: "modern-corporate", name: { km: "សេចក្ដីប្រកាសព័ត៌មាន", en: "Press release" }, desc: { km: "ព័ត៌មានសម្រាប់សារព័ត៌មាន និងទំនាក់ទំនង", en: "News for the press, with contacts" }, build: withStyle("modern-corporate", pressRelease) },

  { id: "contract", category: "agreement", style: "official-state", name: { km: "កិច្ចសន្យា", en: "Contract" }, desc: { km: "ភាគី ក និងភាគី ខ ប្រការ៨ ហត្ថលេខា និងសាក្សី (២ទំព័រ)", en: "Two parties, eight clauses, signatures and witnesses (2 pages)" }, build: contract },
  { id: "authorization", category: "agreement", style: "official-state", name: { km: "លិខិតប្រគល់សិទ្ធិ", en: "Power of attorney" }, desc: { km: "អ្នកប្រគល់សិទ្ធិ អ្នកទទួលសិទ្ធិ វិសាលភាព និងស្នាមមេដៃ", en: "Grantor, representative, scope of authority and thumbprints" }, build: authorization },
  { id: "invoice", category: "business", style: "modern-corporate", name: { km: "វិក្កយបត្រ", en: "Commercial invoice" }, desc: { km: "ក្បាលក្រុមហ៊ុនទំនើប តារាងទំនិញ-សេវាកម្ម ពន្ធ និងសរុបទឹកប្រាក់", en: "Modern corporate header, itemised Khmer/English billing table and totals" }, build: invoice },

  { id: "palm-leaf", category: "heritage", style: "palm-heritage", name: { km: "សាស្ត្រាស្លឹករឹត", en: "Palm-leaf manuscript" }, desc: { km: "ចម្លងតាមច្បាប់ដើម អក្ខរាវិរុទ្ធបច្ចុប្បន្ន និងការពន្យល់", en: "As written, in modern spelling, and explained" }, build: withStyle("palm-heritage", palmLeaf) },
  { id: "kraing", category: "heritage", style: "kraing-black", name: { km: "ក្រាំង", en: "Folding manuscript (kraing)" }, desc: { km: "ក្រាំងខ្មៅចម្លងតាមផ្ទាំង ព្រមរូបគំនូរ និងកំណត់សម្គាល់", en: "Black kraing manuscript, panel by panel with chalk-ink styling" }, build: withStyle("kraing-black", kraing) },
  { id: "inscription", category: "heritage", style: "stone-stele", name: { km: "សិលាចារឹក", en: "Stone inscription" }, desc: { km: "លេខ K. ចម្លងតាមបន្ទាត់ ប្រែ និងពន្យល់ លើស៊ុមថ្មភក់", en: "K. number, line by line, translated and explained on stone stele" }, build: withStyle("stone-stele", inscription) },
  { id: "chronicle", category: "heritage", style: "palm-heritage", name: { km: "ពង្សាវតារ", en: "Chronicle" }, desc: { km: "តាមរជ្ជកាល ព្រមកាលបរិច្ឆេទ ម.ស. និង គ.ស.", en: "Reign by reign, with era dates" }, build: withStyle("palm-heritage", chronicle) },
  { id: "didactic-verse", category: "heritage", style: "palm-heritage", name: { km: "ច្បាប់ទូន្មាន (កំណាព្យ)", en: "Didactic verse (chbab)" }, desc: { km: "ល្បះកំណាព្យ ន័យសង្ខេប និងពាក្យពិបាក", en: "Stanzas, meaning and hard words" }, build: withStyle("palm-heritage", didacticVerse) },

  { id: "thesis", category: "publishing", style: "academic-editorial", name: { km: "សារណាបញ្ចប់ការសិក្សា", en: "Academic thesis" }, desc: { km: "គម្របសាកលវិទ្យាល័យ ចំណងជើងស្រាវជ្រាវ និងមូលន័យសង្ខេប", en: "University cover sheet, research title, advisor and Khmer abstract" }, build: thesis },
  { id: "book-chapter", category: "publishing", style: "academic-editorial", name: { km: "ជំពូកសៀវភៅ", en: "Book chapter" }, desc: { km: "ចំណងជើងជំពូក សម្រង់ ផ្នែកនីមួយៗ និងលេខយោង", en: "Chapter title, epigraph, sections and footnote" }, build: withStyle("academic-editorial", bookChapter) },
  { id: "lesson", category: "publishing", style: "academic-editorial", name: { km: "មេរៀន", en: "Textbook lesson" }, desc: { km: "វត្ថុបំណង ខ្លឹមសារ ពាក្យគន្លឹះ និងលំហាត់", en: "Objectives, content, key words and exercises" }, build: withStyle("academic-editorial", lesson) },
  { id: "newspaper", category: "publishing", style: "modern-corporate", name: { km: "អត្ថបទកាសែត", en: "Newspaper article" }, desc: { km: "ចំណងជើង សេចក្ដីសង្ខេប អ្នកសរសេរ និងសម្រង់សម្ដី", en: "Headline, lead, byline and quote" }, build: withStyle("modern-corporate", newspaper) },
  { id: "magazine", category: "publishing", style: "modern-corporate", name: { km: "ទំព័រទស្សនាវដ្ដី", en: "Magazine page" }, desc: { km: "ប្លង់សេរី៖ រូបភាពធំ និងអត្ថបទពីរជួរ", en: "Free layout: a large picture and two columns" }, build: magazine },

  ...GOVERNMENT_TEMPLATES,
  ...COMMUNITY_TEMPLATES,
];

/** A template's content, renumbered to follow `after` pages (to add it to a document). */
export function templatePages(content: WorkspaceContent, after: number) {
  return content.pages.map((p, i) => ({ ...p, index: after + i }));
}

