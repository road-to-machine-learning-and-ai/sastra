/**
 * Templates for ceremonies and communities, jobs and certificates, and business paperwork,
 * laid out from real Cambodian examples (temple invitations, obituaries, ministry letters of
 * congratulation and condolence, an MOU, the Labour Law's contract rules, the tax rules for
 * invoices). Blanks ("......") mark what to fill in; logos, seals and photos are placeholders to
 * replace with the owner's own (Replace picture). Nothing names a real person or institution.
 */
import type { Shape, TableCell, WorkspaceBlock, WorkspaceContent } from "../types";
import {
  A4, A4_LANDSCAPE, addressee, body, bullet, D, dates, DD, docTitle, docWith, gap, KANTUMRUY, LINE, ML, moul, motto, MT, note, office,
  pic, SIEMREAP, signature, signaturesSideBySide, sub, subject, table, type ElementName,
} from "./kit";
import type { DocTemplate } from "./catalog";
import { applyDocStyle } from "../styles/docStyles";

const styled = (style: Parameters<typeof applyDocStyle>[1], build: () => WorkspaceContent) => () => applyDocStyle(build(), style);

/* ───────── shared pieces ───────── */

/** A logo placeholder at the top left, above the institution's name (as on ministry letters). */
const LOGO_W = 0.11;
const logoTopLeft = (name: ElementName = "logo-placeholder-round") => pic(name, ML, MT, LOGO_W);
/** The institution's name lines under a top-left logo (they start below it). */
const officeUnderLogo = (lines: string[], ref?: string): WorkspaceBlock[] => {
  const out = office(lines, ref);
  out[0] = { ...out[0], style: { ...out[0].style, spacingBefore: 18 } };
  return out;
};
/** Lines beside a top-left logo: an organisation's name in Khmer and English, and its contacts. */
const BESIDE = 104;
const besideLogo = (km: string, en: string, contact: string): WorkspaceBlock[] => [
  moul(km, { align: "left", indent: BESIDE, fontSize: 15.5, spacingBefore: 4 }),
  body(en, { align: "left", indent: BESIDE, fontFamily: KANTUMRUY, fontSize: 12.5, fontWeight: 600, letterSpacing: 4, spacingAfter: 0 }),
  body(contact, { align: "left", indent: BESIDE, fontSize: 12, color: "#57534E", spacingAfter: 26 }),
];
const programme = (rows: [string, string][], color = "#78350F") =>
  table([["វេលាម៉ោង", "កម្មវិធី"], ...rows], { header: true, widths: [1.25, 4], style: { fontFamily: SIEMREAP, fontSize: 13.5, spacingAfter: 6, color } });
const day = (lunar: string) => body(`<b>ថ្ងៃ............ ${lunar} ត្រូវនឹងថ្ងៃទី........ ខែ............ ឆ្នាំ..........</b>`, { fontSize: 14, spacingBefore: 4, spacingAfter: 2 });
const BLESSING = "សូមប្រសិទ្ធិពរជ័យ ឱ្យជួបប្រទះតែសេចក្ដីសុខ សុវត្ថិភាព និងសមប្រកបដោយពុទ្ធពរទាំងបួនប្រការ គឺ អាយុ វណ្ណៈ សុខៈ ពលៈ កុំបីឃ្លៀងឃ្លាតឡើយ។";

/* ───────── Ceremonies and community ───────── */

/** Kathen robe-offering invitation from a pagoda (the season runs from 1 roach Assoch to 15 koet Kadeuk). */
const kathen = (): WorkspaceContent =>
  docWith(A4, [[
    gap(96),
    moul("ពិធីបុណ្យកឋិនទានមហាសាមគ្គី", { fontSize: 22, color: "#8B5A00" }),
    moul(`វត្ត${D}`, { fontSize: 17 }),
    body(`ឃុំ / សង្កាត់${D} ស្រុក / ខណ្ឌ${D} ខេត្ត / រាជធានី${D}`, { align: "center", fontSize: 13.5, spacingAfter: 8 }),
    body(`យើងខ្ញុំទាំងអស់គ្នាជាអាចារ្យ គណៈកម្មការវត្ត និងពុទ្ធបរិស័ទចំណុះជើងវត្ត បានស្រុះស្រួលមូលមិត្តគ្នាជាឯកច្ឆន្ទ ប្រារព្ធធ្វើកម្មវិធីបុណ្យកឋិនទានមហាសាមគ្គី ដើម្បីយកមកវេរប្រគេនដល់ព្រះសង្ឃ ដែលបានគង់ចាំព្រះវស្សាអស់ត្រៃមាស នៅវត្ត${D}។`),
    body("អាស្រ័យដូចបានជម្រាបជូនខាងលើនេះ យើងខ្ញុំសូមនិមន្ត និងគោរពអញ្ជើញ ព្រះតេជព្រះគុណ ឯកឧត្តម លោកជំទាវ លោក លោកស្រី អ្នកនាងកញ្ញា និងពុទ្ធបរិស័ទទាំងអស់ មេត្តាអញ្ជើញចូលរួមចាប់មគ្គផល ទៅតាមកម្លាំងសទ្ធាជ្រះថ្លា។"),
    moul("កម្មវិធីបុណ្យ", { fontSize: 15, spacingBefore: 4 }),
    day("......រោច ខែអស្សុជ ឆ្នាំ.......... ព.ស. .........."),
    programme([["ម៉ោង ០៥:០០ ល្ងាច", "ជួបជុំពុទ្ធបរិស័ទ នមស្ការព្រះរតនត្រ័យ សមាទានសីល"], ["ម៉ោង ០៧:០០ យប់", "និមន្តព្រះសង្ឃចម្រើនព្រះបរិត្ត និងសម្ដែងធម្មទេសនា"]]),
    day("......រោច ខែអស្សុជ ឆ្នាំ.......... ព.ស. .........."),
    programme([
      ["ម៉ោង ០៦:៣០ ព្រឹក", "ប្រគេនយាគូ និងរាប់បាត្រ"],
      ["ម៉ោង ០៩:០០ ព្រឹក", "ដង្ហែអង្គកឋិនប្រទក្សិណជុំវិញព្រះវិហារ ៣ ជុំ"],
      ["ម៉ោង ១០:០០ ព្រឹក", "វេរអង្គកឋិន និងប្រកាសលទ្ធផលបច្ច័យ"],
      ["ម៉ោង ១១:០០ ព្រឹក", "វេរចង្ហាន់ប្រគេនព្រះសង្ឃ និងពិសាអាហារ"],
    ]),
    body(`<b>អ្នកផ្ដើមបុណ្យ៖</b> គណៈកម្មការវត្ត អាចារ្យ${D} និងពុទ្ធបរិស័ទចំណុះជើងវត្ត${D}`, { spacingBefore: 4 }),
    body(`<b>ព័ត៌មានបន្ថែម៖</b> ទូរស័ព្ទ ${D}`),
    body(`សូមសព្វសត្វលោកទាំងអស់ ប្រកបតែនឹងសេចក្ដីសុខ។ ${BLESSING}`, { align: "center", fontSize: 13.5, color: "#8B5A00", spacingBefore: 6 }),
  ], [pic("stupa", 0.5 - 0.035, MT, 0.07), pic("lotus", 0.5 - 0.035 - 0.12, MT + 0.045, 0.08), pic("lotus", 0.5 + 0.035 + 0.04, MT + 0.045, 0.08)]]);

/** A funeral announcement (ដំណឹងមរណភាព): photo, family's notice, the funeral programme. */
const funeral = (): WorkspaceContent =>
  docWith(A4, [[
    moul("ដំណឹងមរណភាព", { fontSize: 26, color: "#111111", indent: 140, spacingBefore: 14 }),
    moul(`លោក / លោកស្រី / ឧបាសក / ឧបាសិកា ${D}`, { fontSize: 16, color: "#111111", indent: 140 }),
    body("ជន្មាយុ ...... ឆ្នាំ", { align: "center", indent: 140, fontSize: 15, spacingAfter: 42 }),
    body(`ខ្ញុំព្រះករុណា យើងខ្ញុំ ឈ្មោះ${D} ព្រមទាំងកូនចៅ និងបងប្អូនញាតិមិត្តទាំងអស់ មានទុក្ខសោកជាទម្ងន់ សូមជម្រាបជូនដំណឹងថា ${D} បានទទួលមរណភាព កាលពីថ្ងៃ............ ......កើត / រោច ខែ............ ឆ្នាំ.......... ព.ស. .......... ត្រូវនឹងថ្ងៃទី........ ខែ............ ឆ្នាំ.......... វេលាម៉ោង.......... ក្នុងជន្មាយុ ...... ឆ្នាំ ដោយរោគាពាធ។`),
    body(`សពកើតនៅក្នុងពុទ្ធសករាជ .......... គ្រិស្តសករាជ .......... នៅភូមិ${D} ឃុំ${D} ស្រុក${D} ខេត្ត${D}។`),
    body("ពិធីបុណ្យឈាបនកិច្ច នឹងប្រព្រឹត្តទៅដូចមានរាយនៅខាងក្រោមនេះ៖"),
    day("......កើត / រោច ខែ............"),
    programme([["ម៉ោង ០២:៣០ រសៀល", "តម្កល់សព នមស្ការព្រះរតនត្រ័យ សមាទានសីល"], ["ម៉ោង ០៧:០០ យប់", "និមន្តព្រះសង្ឃចម្រើនព្រះបរិត្ត និងសម្ដែងធម្មទេសនា"]], "#111111"),
    day("......កើត / រោច ខែ............"),
    programme([
      ["ម៉ោង ០៧:០០ ព្រឹក", "វេរភត្តាហារប្រគេនព្រះសង្ឃ"],
      ["ម៉ោង ១០:០០ ព្រឹក", "ដារបង្សុកូលឧទ្ទិសជូនវិញ្ញាណក្ខន្ធ"],
      ["ម៉ោង ០១:០០ រសៀល", `ដង្ហែសពទៅបូជានៅឈាបនដ្ឋានវត្ត${D}`],
    ], "#111111"),
    body(`<b>ទីតាំងតម្កល់សព៖</b> ${DD}`),
    body(`<b>ព័ត៌មានបន្ថែម៖</b> សូមទាក់ទងលេខទូរស័ព្ទ ${D}`),
    body("សូមវិញ្ញាណក្ខន្ធ បានទៅកាន់សុគតិភព កុំបីឃ្លៀងឃ្លាតឡើយ។", { align: "center", fontWeight: 700, spacingBefore: 6 }),
    body("ក្រុមគ្រួសារសព សូមថ្លែងអំណរគុណ", { align: "right", fontSize: 14 }),
  ], [pic("photo-placeholder", ML, MT, 0.15), pic("frame-oval-photo", ML - 0.012, MT - 0.012, 0.174, { fill: "#111111" }), pic("mourning-ribbon", 1 - ML - 0.06, MT, 0.06)]]);

/** Housewarming invitation (ពិធីឡើងគេហដ្ឋានថ្មី). */
const housewarming = (): WorkspaceContent =>
  docWith(A4, [[
    gap(110),
    moul("សំបុត្រអញ្ជើញ", { fontSize: 24, color: "#8B1E1E" }),
    moul("ពិធីឡើងគេហដ្ឋានថ្មី", { fontSize: 18, color: "#B4861C", spacingAfter: 8 }),
    body(`ខ្ញុំបាទ${D} និងភរិយា${D}`, { align: "center", fontFamily: SIEMREAP, fontSize: 15 }),
    moul("មានកិត្តិយសសូមគោរពអញ្ជើញ", { fontSize: 16, color: "#8B1E1E", spacingBefore: 4 }),
    body("ឯកឧត្តម លោកជំទាវ លោក លោកស្រី អ្នកនាងកញ្ញា អញ្ជើញចូលរួមជាភ្ញៀវកិត្តិយស ក្នុងពិធីឡើងគេហដ្ឋានថ្មីរបស់យើងខ្ញុំ ដែលនឹងប្រព្រឹត្តទៅនៅ៖", { align: "center", fontFamily: SIEMREAP, fontSize: 14.5 }),
    body(`ថ្ងៃ............ ទី........ ខែ............ ឆ្នាំ..........<br>ផ្ទះលេខ ...... ផ្លូវ ...... ភូមិ${D} សង្កាត់${D} ខណ្ឌ${D} រាជធានី / ខេត្ត${D}`, { align: "center", fontFamily: SIEMREAP, fontSize: 14.5, fontWeight: 700, spacingAfter: 8 }),
    programme([
      ["ល្ងាច ម៉ោង ០៥:០០", "និមន្តព្រះសង្ឃចម្រើនព្រះបរិត្ត"],
      ["ព្រឹក ម៉ោង ០៦:៣០", "វេរចង្ហាន់ប្រគេនព្រះសង្ឃ"],
      ["ព្រឹក ម៉ោង ០៩:០០", "ពិធីឡើងគេហដ្ឋានថ្មី"],
      ["ថ្ងៃត្រង់ ម៉ោង ១១:០០", "អញ្ជើញភ្ញៀវកិត្តិយសពិសាភោជនាហារ"],
    ], "#8B1E1E"),
    body(`<b>ទំនាក់ទំនង៖</b> ${D} · ${D}`, { align: "center", fontFamily: SIEMREAP, fontSize: 13.5 }),
    body("វត្តមានរបស់ ឯកឧត្តម លោកជំទាវ លោក លោកស្រី គឺជាកិត្តិយស និងជាសិរីមង្គលដ៏ឧត្តុង្គឧត្តមសម្រាប់គ្រួសារយើងខ្ញុំ។ សូមអរគុណ!", { align: "center", fontFamily: SIEMREAP, fontSize: 13.5, color: "#8B1E1E", spacingBefore: 6 }),
  ], [pic("khmer-house", 0.5 - 0.075, MT, 0.15, { fill: "#8B1E1E" })]]);

/** A letter of congratulation on an appointment or an honour (as ministries send them). */
const congratulation = (): WorkspaceContent =>
  docWith(A4, [[
    ...motto(),
    ...officeUnderLogo([`ក្រសួង / ស្ថាប័ន${D}`], "លេខ៖ ............"),
    docTitle("លិខិតអបអរសាទរ"),
    ...addressee("សូមគោរពជូន", `ឯកឧត្តម / លោកជំទាវ ${DD}`),
    body("ជាទីគោរពដ៏ខ្ពង់ខ្ពស់បំផុត!", { align: "right", italic: true, spacingAfter: 6 }),
    body(`ក្នុងឱកាសដ៏មហានក្ខត្តឫក្ស ដែល ឯកឧត្តម / លោកជំទាវ ត្រូវបាន${DD} ខ្ញុំសូមសម្ដែងនូវអំណរសាទរយ៉ាងជ្រាលជ្រៅបំផុត ជូនចំពោះ ឯកឧត្តម / លោកជំទាវ។`),
    body(`ខ្ញុំជឿជាក់ថា ជាមួយនឹងបទពិសោធន៍ និងសមត្ថភាពដ៏ខ្ពង់ខ្ពស់ ឯកឧត្តម / លោកជំទាវ នឹងបំពេញភារកិច្ចថ្មីនេះ ប្រកបដោយជោគជ័យ និងផ្លែផ្កា ${LINE}`),
    body(`ឆ្លៀតក្នុងឱកាសដ៏មហាមង្គលនេះ ខ្ញុំសូមបួងសួងដល់គុណបុណ្យព្រះរតនត្រ័យ និងវត្ថុស័ក្តិសិទ្ធិទាំងឡាយក្នុងលោក ${BLESSING}`),
    body("សូម ឯកឧត្តម / លោកជំទាវ មេត្តាទទួលនូវការគោរពដ៏ខ្ពង់ខ្ពស់ និងអំណរសាទរដ៏ស្មោះស្ម័គ្រពីខ្ញុំ។"),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature([D]),
  ], [logoTopLeft()]]);

/** A message of condolence to a bereaved family. */
const condolence = (): WorkspaceContent =>
  docWith(A4, [[
    ...motto(),
    ...officeUnderLogo([`ក្រសួង / ស្ថាប័ន${D}`]),
    docTitle("សារលិខិតរំលែកទុក្ខ"),
    moul(`ជូនចំពោះ ក្រុមគ្រួសារនៃសព ${DD}`, { fontSize: 15, spacingBefore: 4, spacingAfter: 8 }),
    body(`ខ្ញុំ និងមន្ត្រីរាជការទាំងអស់ មានសេចក្ដីតក់ស្លុត និងសោកស្ដាយជាទីបំផុត ដោយបានទទួលដំណឹងថា ${D} ដែលជា${DD} បានទទួលមរណភាព កាលពីថ្ងៃទី........ ខែ............ ឆ្នាំ.......... ក្នុងជន្មាយុ ...... ឆ្នាំ។`),
    body(`ការបាត់បង់${D} គឺជាការបាត់បង់ដ៏ធំធេងសម្រាប់ក្រុមគ្រួសារ និងសម្រាប់${D}។ ក្នុងនាមខ្ញុំផ្ទាល់ និងក្នុងនាម${D} ខ្ញុំសូមសម្ដែងនូវសមានទុក្ខ និងសេចក្ដីសោកស្ដាយយ៉ាងក្រៀមក្រំបំផុត ជូនចំពោះក្រុមគ្រួសារនៃសព។`),
    body("សូមវិញ្ញាណក្ខន្ធនៃសព បានទៅកាន់សុគតិភព កុំបីឃ្លៀងឃ្លាតឡើយ។ សូមក្រុមគ្រួសារនៃសព មេត្តាទទួលនូវការចូលរួមរំលែកទុក្ខដ៏ក្រៀមក្រំបំផុតពីខ្ញុំ។"),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature([D]),
  ], [logoTopLeft(), pic("mourning-ribbon", 1 - ML - 0.05, MT, 0.05)]]);

/** An association's appeal for donations, on its letterhead (logo, Khmer and English name). */
const appeal = (): WorkspaceContent =>
  docWith(A4, [[
    ...besideLogo(`សមាគម / អង្គការ${D}`, `${D} ASSOCIATION`, `អាសយដ្ឋាន៖ ${D} · ទូរស័ព្ទ៖ ${D} · អ៊ីមែល៖ ${D}`),
    docTitle("សេចក្ដីអំពាវនាវ", { fontSize: 22 }),
    moul(`ស្ដីពីការចូលរួមឧបត្ថម្ភ${DD}`, { fontSize: 15, spacingAfter: 8 }),
    sub("១. ហេតុផល និងតម្រូវការ"),
    body(LINE + LINE + LINE),
    sub("២. គោលដៅថវិកា និងការប្រើប្រាស់"),
    table(
      [["ល.រ", "ការប្រើប្រាស់", "ថវិកាប៉ាន់ស្មាន"], ["១", DD, "......"], ["២", DD, "......"], ["៣", DD, "......"], [{ html: "<b>សរុប</b>", colspan: 2, header: true }, { html: "", covered: true }, "<b>......</b>"]],
      { header: true, widths: [0.5, 3.2, 1.3] },
    ),
    sub("៣. របៀបចូលរួម"),
    bullet(`បរិច្ចាគតាមគណនីធនាគារ ${D} ឈ្មោះគណនី ${D} លេខគណនី ${D}`),
    bullet(`បរិច្ចាគតាមកម្មវិធីទូទាត់ (KHQR)៖ ${D}`),
    bullet(`ប្រគល់ជាសម្ភារៈ នៅ${DD}`),
    sub("៤. ទំនាក់ទំនង"),
    body(`លោក / លោកស្រី ${D} ទូរស័ព្ទ ${D}`),
    body(`យើងខ្ញុំសូមថ្លែងអំណរគុណយ៉ាងជ្រាលជ្រៅ ចំពោះសប្បុរសជនទាំងអស់ ដែលបានចូលរួមចំណែក។ ${BLESSING}`, { spacingBefore: 4 }),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature(["ប្រធានសមាគម"]),
  ], [logoTopLeft()]]);

/* ───────── Agreements ───────── */

/** A memorandum of understanding between two institutions (Khmer; an English copy is made the same way). */
const mou = (): WorkspaceContent =>
  docWith(A4, ...[
    [
      ...motto(),
      // The two parties' logos sit in this gap.
      gap(150),
      docTitle("អនុស្សរណៈនៃការយោគយល់គ្នា", { fontSize: 24, spacingBefore: 10 }),
      moul("រវាង", { fontSize: 16, spacingBefore: 8 }),
      moul(`${DD}`, { fontSize: 17 }),
      moul("និង", { fontSize: 16 }),
      moul(`${DD}`, { fontSize: 17, spacingAfter: 10 }),
      moul("ស្ដីពី", { fontSize: 16 }),
      moul(`${DD}${D}`, { fontSize: 17, spacingAfter: 160 }),
      moul("ខែ............ ឆ្នាំ..........", { fontSize: 15 }),
    ],
    [
      sub("ផ្នែកទី ១ បុព្វកថា"),
      body(`ដោយយល់ថា ${LINE}`),
      body(`ដោយយល់ថា ${LINE}`),
      body(`${DD} (តទៅនេះហៅថា «ភាគី ក») និង ${DD} (តទៅនេះហៅថា «ភាគី ខ») បានព្រមព្រៀងគ្នាដូចតទៅ៖`),
      sub("ផ្នែកទី ២ គោលបំណង និងវិសាលភាព"),
      body(`<b>ប្រការ ១.-</b> អនុស្សរណៈនេះមានគោលបំណង${LINE}`),
      body(`<b>ប្រការ ២.-</b> វិសាលភាពនៃកិច្ចសហប្រតិបត្តិការ រួមមាន៖ ${LINE}`),
      sub("ផ្នែកទី ៣ ការទទួលខុសត្រូវរបស់ភាគី"),
      body(`<b>ប្រការ ៣.-</b> ភាគី ក ទទួលខុសត្រូវ${LINE}`),
      body(`<b>ប្រការ ៤.-</b> ភាគី ខ ទទួលខុសត្រូវ${LINE}`),
      sub("ផ្នែកទី ៤ អវសានប្បញ្ញត្តិ"),
      body("<b>ប្រការ ៥.-</b> អនុស្សរណៈនេះចូលជាធរមាន ចាប់ពីថ្ងៃចុះហត្ថលេខា និងមានសុពលភាពរយៈពេល ...... ឆ្នាំ។ ភាគីណាមួយដែលចង់បន្តសុពលភាព ត្រូវស្នើជាលាយលក្ខណ៍អក្សរ យ៉ាងតិច ៦០ ថ្ងៃ មុនថ្ងៃផុតកំណត់។"),
      body("<b>ប្រការ ៦.-</b> ការកែប្រែអនុស្សរណៈនេះ ធ្វើឡើងតាមការព្រមព្រៀងជាលាយលក្ខណ៍អក្សររបស់ភាគីទាំងពីរ។"),
      body("<b>ប្រការ ៧.-</b> អនុស្សរណៈនេះ ធ្វើឡើងជាពីរភាសាច្បាប់ដើម គឺភាសាខ្មែរ និងភាសាអង់គ្លេស ដែលមានតម្លៃអនុវត្តស្មើគ្នា។"),
      body(`ធ្វើនៅ${D} ថ្ងៃទី........ ខែ............ ឆ្នាំ..........`, { align: "right", spacingBefore: 8 }),
      table(
        [
          ["<b>តំណាងភាគី ក</b>", "<b>តំណាងភាគី ខ</b>"],
          ["ហត្ថលេខា ៖<br><br><br>", "ហត្ថលេខា ៖<br><br><br>"],
          [`ឈ្មោះ ៖ ${D}`, `ឈ្មោះ ៖ ${D}`],
          [`មុខងារ ៖ ${D}`, `មុខងារ ៖ ${D}`],
          [`កាលបរិច្ឆេទ ៖ ${D}`, `កាលបរិច្ឆេទ ៖ ${D}`],
        ],
        { borderless: true, widths: [1, 1], style: { fontSize: 14, spacingBefore: 6 } },
      ),
    ],
  ].map((blocks, i): [WorkspaceBlock[], Shape[]] => [blocks, i === 0 ? [pic("logo-placeholder-round", 0.2, 0.15, 0.14), pic("logo-placeholder-round", 1 - 0.2 - 0.14, 0.15, 0.14)] : []]));

/* ───────── Jobs and certificates ───────── */

/** An employment contract under the Labour Law (fixed or undetermined duration). */
const employmentContract = (): WorkspaceContent =>
  docWith(A4, ...[
    [
      ...motto(),
      docTitle("កិច្ចសន្យាការងារ", { fontSize: 22, spacingBefore: 6 }),
      body("☐ មានថិរវេលាកំណត់ (មិនលើស ២ ឆ្នាំ រួមទាំងការបន្ត)     ☐ មានថិរវេលាមិនកំណត់", { align: "center", fontSize: 14, spacingAfter: 8 }),
      body(`<b>និយោជក៖</b> ក្រុមហ៊ុន / ស្ថាប័ន${DD} អាសយដ្ឋាន${DD} តំណាងដោយ${D} មុខងារ${D} តទៅនេះហៅថា «និយោជក»។`),
      body(`<b>កម្មករនិយោជិត៖</b> ឈ្មោះ${D} ភេទ...... កើតថ្ងៃទី........ ខែ............ ឆ្នាំ.......... សញ្ជាតិ${D} អត្តសញ្ញាណប័ណ្ណលេខ${D} ទីលំនៅ${DD} តទៅនេះហៅថា «កម្មករនិយោជិត»។`),
      body("ភាគីទាំងពីរបានព្រមព្រៀងគ្នា ស្របតាមច្បាប់ស្ដីពីការងារ នៃព្រះរាជាណាចក្រកម្ពុជា ដូចតទៅ៖"),
      body(`<b>ប្រការ ១.- មុខតំណែង និងកន្លែងធ្វើការ៖</b> កម្មករនិយោជិតបំពេញការងារជា${D} នៅ${D}។`),
      body(`<b>ប្រការ ២.- រយៈពេល៖</b> ចាប់ពីថ្ងៃទី........ ខែ............ ឆ្នាំ.......... ដល់ថ្ងៃទី........ ខែ............ ឆ្នាំ.......... (សម្រាប់កិច្ចសន្យាមានថិរវេលាកំណត់)។`),
      body("<b>ប្រការ ៣.- ការសាកល្បង៖</b> រយៈពេលសាកល្បង ...... ខែ (មិនលើស ៣ ខែ សម្រាប់បុគ្គលិកទូទៅ ២ ខែ សម្រាប់កម្មករជំនាញ និង ១ ខែ សម្រាប់កម្មករមិនមានជំនាញ)។"),
      body(`<b>ប្រការ ៤.- ប្រាក់ឈ្នួល៖</b> ប្រាក់ឈ្នួលប្រចាំខែ ${D} បើកផ្ដល់ជូននៅថ្ងៃ......... នៃខែនីមួយៗ តាម${D}។ កម្មករនិយោជិតទទួលបានប្រាក់អតីតភាពការងារ ស្របតាមច្បាប់។`),
      body("<b>ប្រការ ៥.- ម៉ោងធ្វើការ៖</b> មិនលើស ៨ ម៉ោងក្នុងមួយថ្ងៃ ឬ ៤៨ ម៉ោងក្នុងមួយសប្ដាហ៍ ព្រមទាំងថ្ងៃឈប់សម្រាកប្រចាំសប្ដាហ៍។ ការងារបន្ថែមម៉ោងត្រូវបានទូទាត់ ១៥០% ឬ ២០០% នៅពេលយប់ ថ្ងៃអាទិត្យ ឬថ្ងៃបុណ្យ។"),
    ],
    [
      body("<b>ប្រការ ៦.- ការឈប់សម្រាក៖</b> ការឈប់សម្រាកប្រចាំឆ្នាំ ១,៥ ថ្ងៃ ក្នុងមួយខែនៃការងារ ថ្ងៃបុណ្យសាធារណៈ ការឈប់សម្រាកពិសេស (រហូតដល់ ៧ ថ្ងៃ) ការឈប់សម្រាកដោយមានជំងឺ (មានវិញ្ញាបនបត្រពេទ្យ) និងការឈប់សម្រាកលំហែមាតុភាព ៩០ ថ្ងៃ ស្របតាមច្បាប់។"),
      body("<b>ប្រការ ៧.- កាតព្វកិច្ច៖</b> កម្មករនិយោជិតត្រូវគោរពបទបញ្ជាផ្ទៃក្នុង រក្សាការសម្ងាត់ និងថែរក្សាទ្រព្យសម្បត្តិរបស់និយោជក។"),
      body("<b>ប្រការ ៨.- ការបញ្ចប់កិច្ចសន្យា៖</b> ភាគីដែលចង់បញ្ចប់កិច្ចសន្យា ត្រូវជូនដំណឹងជាមុន ស្របតាមរយៈពេលដែលច្បាប់កំណត់ទៅតាមអតីតភាពការងារ។ នៅពេលបញ្ចប់ និយោជកត្រូវទូទាត់ប្រាក់ដែលនៅសល់ និងចេញលិខិតបញ្ជាក់ការងារជូនកម្មករនិយោជិត តាមការស្នើសុំ។"),
      body(`<b>ប្រការ ៩.- វិវាទ៖</b> វិវាទទាំងឡាយ ត្រូវដោះស្រាយដោយការចរចា ហើយបើមិនសម្រេចបាន ត្រូវដោះស្រាយតាមនីតិវិធីច្បាប់ស្ដីពីការងារ។ ${LINE}`),
      body("<b>ប្រការ ១០.- អវសានប្បញ្ញត្តិ៖</b> កិច្ចសន្យានេះធ្វើឡើងជាពីរច្បាប់ ដែលមានតម្លៃស្មើគ្នា ភាគីនីមួយៗរក្សាទុកមួយច្បាប់។"),
      body(`ធ្វើនៅ${D} ថ្ងៃទី........ ខែ............ ឆ្នាំ..........`, { align: "right", spacingBefore: 8 }),
      signaturesSideBySide(["កម្មករនិយោជិត", "និយោជក"], "(ហត្ថលេខា និងឈ្មោះ)"),
    ],
  ].map((blocks): [WorkspaceBlock[]] => [blocks]));

/** A request for leave (ពាក្យសុំច្បាប់ឈប់សម្រាក), with the supervisor's and HR's boxes. */
const leaveRequest = (): WorkspaceContent =>
  docWith(A4, [[
    ...motto(),
    ...office([`ក្រុមហ៊ុន / ស្ថាប័ន${D}`, `ផ្នែក${D}`]),
    docTitle("ពាក្យសុំច្បាប់ឈប់សម្រាក", { fontSize: 20 }),
    ...addressee("សូមគោរពជូន", `លោក / លោកស្រី ប្រធាន${D}`),
    subject("កម្មវត្ថុ៖", "សំណើសុំច្បាប់ឈប់សម្រាករយៈពេល ...... ថ្ងៃ ចាប់ពីថ្ងៃទី........ ខែ............ ឆ្នាំ.......... ដល់ថ្ងៃទី........ ខែ............ ឆ្នាំ..........", true),
    body(`ខ្ញុំបាទ / នាងខ្ញុំ ឈ្មោះ${D} ភេទ...... តួនាទី${D} ផ្នែក${D} សូមគោរពស្នើសុំច្បាប់ឈប់សម្រាក ដោយមូលហេតុ៖`),
    table(
      [["☐ ការឈប់សម្រាកប្រចាំឆ្នាំ", "☐ ការឈប់សម្រាកពិសេស"], ["☐ ការឈប់សម្រាកដោយមានជំងឺ (ភ្ជាប់វិញ្ញាបនបត្រពេទ្យ)", "☐ ការឈប់សម្រាកលំហែមាតុភាព"], [`☐ ផ្សេងៗ៖ ${D}`, ""]],
      { borderless: true, widths: [1, 1], style: { fontSize: 14 } },
    ),
    body(`<b>ពន្យល់បន្ថែម៖</b> ${LINE}`),
    body(`<b>អ្នកទទួលការងារជំនួស៖</b> ${D}   <b>ទូរស័ព្ទទំនាក់ទំនងពេលឈប់សម្រាក៖</b> ${D}`),
    body("អាស្រ័យដូចបានគោរពជម្រាបជូនខាងលើ សូម លោក / លោកស្រី ប្រធាន មេត្តាពិនិត្យ និងអនុញ្ញាតដោយក្ដីអនុគ្រោះ។"),
    body(`${D} ថ្ងៃទី........ ខែ............ ឆ្នាំ..........`, { align: "right", spacingBefore: 6 }),
    table(
      [
        ["<b>យោបល់ប្រធានផ្នែក</b><br>☐ ឯកភាព   ☐ មិនឯកភាព<br><br><br>", "<b>ផ្នែកធនធានមនុស្ស</b><br>ច្បាប់ប្រចាំឆ្នាំនៅសល់ ...... ថ្ងៃ<br><br><br>", "<b>ហត្ថលេខាអ្នកស្នើសុំ</b><br><br><br><br>"],
      ],
      { widths: [1, 1, 1], style: { fontSize: 13.5, align: "center", spacingBefore: 6 } },
    ),
  ]]);

/** A Khmer CV (ប្រវត្តិរូបសង្ខេប), with a 4×6 photo top right. */
const cv = (): WorkspaceContent =>
  docWith(A4, [[
    docTitle("ប្រវត្តិរូបសង្ខេប", { fontSize: 22, align: "left", spacingBefore: 0 }),
    body("CURRICULUM VITAE", { fontFamily: KANTUMRUY, fontSize: 13, fontWeight: 700, letterSpacing: 8, color: "#78716C", spacingAfter: 10 }),
    sub("១. ព័ត៌មានផ្ទាល់ខ្លួន"),
    table(
      [
        ["គោត្តនាម-នាម", D, ""], ["ភេទ / សញ្ជាតិ", D, ""], ["ថ្ងៃខែឆ្នាំកំណើត", D, ""],
        ["ទីកន្លែងកំណើត", `ភូមិ${D} ឃុំ / សង្កាត់${D}`, ""], ["", `ស្រុក / ខណ្ឌ${D} ខេត្ត${D}`, ""],
        ["អាសយដ្ឋានបច្ចុប្បន្ន", DD, ""], ["ទូរស័ព្ទ / អ៊ីមែល", `${D} / ${D}`, ""], ["ស្ថានភាពគ្រួសារ", D, ""],
      ],
      { borderless: true, widths: [1.25, 2.3, 1.05], style: { fontSize: 14 } },
    ),
    sub("២. ព័ត៌មានគ្រួសារ"),
    body(`ឪពុកឈ្មោះ${D} មុខរបរ${D}   ម្ដាយឈ្មោះ${D} មុខរបរ${D}`),
    sub("៣. ប្រវត្តិការសិក្សា"),
    table([["កម្រិត", "គ្រឹះស្ថានសិក្សា", "ឆ្នាំ"], ["បរិញ្ញាបត្រ", DD, "២០...–២០..."], ["វិទ្យាល័យ", DD, "២០...–២០..."], ["អនុវិទ្យាល័យ", DD, "២០...–២០..."]], { header: true, widths: [1.2, 3, 1.1] }),
    sub("៤. បទពិសោធន៍ការងារ"),
    table([["រយៈពេល", "តួនាទី និងស្ថាប័ន", "ការងារសំខាន់ៗ"], ["២០...–២០...", D, D], ["២០...–២០...", D, D]], { header: true, widths: [1.1, 2, 2.2] }),
    sub("៥. ភាសា និងជំនាញ"),
    table([["ភាសា / ជំនាញ", "និយាយ", "សរសេរ", "កម្រិត"], ["ភាសាខ្មែរ", "ល្អណាស់", "ល្អណាស់", "កម្រិតខ្ពស់"], ["ភាសាអង់គ្លេស", "......", "......", "......"], ["កុំព្យូទ័រ", "......", "......", "......"]], { header: true, widths: [1.6, 1, 1, 1.2] }),
    sub("៦. អ្នកធានាអះអាង"),
    bullet(`${D} តួនាទី${D} ទូរស័ព្ទ${D}`),
    bullet(`${D} តួនាទី${D} ទូរស័ព្ទ${D}`),
    body("ខ្ញុំសូមធានាអះអាងថា ព័ត៌មានខាងលើពិតជាត្រឹមត្រូវ ប្រាកដមែន។", { spacingBefore: 6 }),
    body(`${D} ថ្ងៃទី........ ខែ............ ឆ្នាំ..........<br>ហត្ថលេខា<br><br><br>${D}`, { align: "right", spacingBefore: 4 }),
  ], [pic("photo-placeholder", 1 - ML - 0.15, MT + 0.07, 0.15)]]);

/** An employment certificate (Labour Law, art. 93: dates and jobs held) or reference letter. */
const workCertificate = (): WorkspaceContent =>
  docWith(A4, [[
    ...motto(),
    ...officeUnderLogo([`ក្រុមហ៊ុន / ស្ថាប័ន${D}`], "លេខ៖ ............"),
    docTitle("លិខិតបញ្ជាក់ការងារ", { fontSize: 21 }),
    body(`ខ្ញុំបាទ / នាងខ្ញុំ ${D} ជា${D} នៃ${D} សូមបញ្ជាក់ថា៖`, { spacingBefore: 8 }),
    table(
      [["ឈ្មោះ", D], ["ភេទ / ថ្ងៃខែឆ្នាំកំណើត", D], ["តួនាទី", D], ["ផ្នែក", D], ["ចាប់ពីថ្ងៃទី", "........ ខែ............ ឆ្នាំ.........."], ["ដល់ថ្ងៃទី", "........ ខែ............ ឆ្នាំ.......... (ឬ នៅបម្រើការងាររហូតមកដល់បច្ចុប្បន្ន)"]],
      { headerColumn: true, widths: [1.3, 3] },
    ),
    body(`ក្នុងអំឡុងពេលបម្រើការងារ សាមីខ្លួនបានបំពេញការងារប្រកបដោយ${D} ${LINE}`),
    body("លិខិតនេះចេញជូនសាមីខ្លួន ដើម្បីប្រើប្រាស់តាមការដែលអាចប្រើបាន។", { spacingBefore: 4 }),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature(["នាយក / ប្រធានផ្នែកធនធានមនុស្ស"]),
  ], [logoTopLeft()]]);

/** A training or course completion certificate (landscape), signed and sealed by its organiser. */
const trainingCertificate = (): WorkspaceContent =>
  docWith(A4_LANDSCAPE, [[
    gap(56),
    moul("វិញ្ញាបនបត្របញ្ជាក់ការសិក្សា", { fontSize: 28, color: "#8B5A00" }),
    body("CERTIFICATE OF COMPLETION", { align: "center", fontFamily: KANTUMRUY, fontSize: 15, fontWeight: 700, letterSpacing: 10, color: "#78716C", spacingAfter: 10 }),
    body("ផ្ដល់ជូន / This is to certify that", { align: "center", fontSize: 15 }),
    moul(DD, { fontSize: 24, spacingBefore: 4, spacingAfter: 6 }),
    body(`បានបញ្ចប់វគ្គបណ្ដុះបណ្ដាលស្ដីពី «${DD}» ចាប់ពីថ្ងៃទី........ ខែ............ ឆ្នាំ.......... ដល់ថ្ងៃទី........ ខែ............ ឆ្នាំ.......... ប្រកបដោយជោគជ័យ។`, { align: "center", fontSize: 15 }),
    body("has successfully completed the training course above.", { align: "center", fontFamily: KANTUMRUY, fontSize: 13, color: "#57534E", spacingAfter: 10 }),
    table(
      [[`លេខ៖ ......../២០...<br>${D} ថ្ងៃទី........ ខែ............ ឆ្នាំ..........`, "", `<b>${D}</b><br><br><br><br>${D}`]],
      { borderless: true, widths: [1.3, 1, 1.3], style: { fontSize: 14, align: "center" } },
    ),
  ], [
    pic("frame-certificate", 0, 0, 1, { landscape: true, h: 1, behind: true, stretch: true }),
    pic("logo-placeholder-round", 0.5 - 0.045, 0.075, 0.09, { landscape: true }),
    pic("rosette-seal", 0.5 - 0.04, 0.68, 0.08, { landscape: true }),
  ]]);

/** A certificate of appreciation for a donor, partner or volunteer (landscape). */
const appreciation = (): WorkspaceContent =>
  docWith({ ...A4_LANDSCAPE, style: "ministry-kbach" }, [[
    ...motto(),
    gap(8),
    moul("លិខិតថ្លែងអំណរគុណ", { fontSize: 28, color: "#065F46", spacingBefore: 4 }),
    body("CERTIFICATE OF APPRECIATION", { align: "center", fontFamily: KANTUMRUY, fontSize: 14, fontWeight: 700, letterSpacing: 10, color: "#78716C", spacingAfter: 8 }),
    body("សូមថ្លែងអំណរគុណយ៉ាងជ្រាលជ្រៅចំពោះ", { align: "center", fontSize: 15 }),
    moul(DD, { fontSize: 23, spacingBefore: 2, spacingAfter: 4 }),
    body(`ដែលបានចូលរួមឧបត្ថម្ភ${DD} ដោយសទ្ធាជ្រះថ្លា។ ${BLESSING}`, { align: "center", fontSize: 14.5 }),
    table(
      [["", "", `${D} ថ្ងៃទី........ ខែ............ ឆ្នាំ..........<br><b>${D}</b><br><br><br>${D}`]],
      { borderless: true, widths: [1.3, 1, 1.4], style: { fontSize: 14, align: "center", spacingBefore: 4 } },
    ),
  ], [pic("logo-placeholder-round", ML * 0.8, 0.08, 0.085, { landscape: true })]]);

/** A recruitment announcement (សេចក្ដីជូនដំណឹងស្ដីពីការជ្រើសរើសបុគ្គលិក). */
const recruitment = (): WorkspaceContent =>
  docWith(A4, [[
    ...motto(),
    ...officeUnderLogo([`ក្រសួង / ក្រុមហ៊ុន${D}`], "លេខ៖ ............"),
    docTitle("សេចក្ដីជូនដំណឹង", { fontSize: 21 }),
    moul(`ស្ដីពីការជ្រើសរើសបុគ្គលិក${D}`, { fontSize: 15, spacingAfter: 8 }),
    body(`${D} មានបំណងជ្រើសរើសបុគ្គលិក ចំនួន ...... នាក់ ដូចខាងក្រោម៖`),
    table([["ល.រ", "មុខតំណែង", "ចំនួន", "ទីកន្លែងធ្វើការ"], ["១", D, "......", D], ["២", D, "......", D]], { header: true, widths: [0.5, 2.4, 0.8, 1.8] }),
    sub("លក្ខខណ្ឌ"),
    bullet("ជាពលរដ្ឋខ្មែរ មានអាយុពី ...... ដល់ ...... ឆ្នាំ"),
    bullet(`មានសញ្ញាបត្រ${D} ឬបទពិសោធន៍ការងារ ...... ឆ្នាំ`),
    bullet(`ចេះប្រើកុំព្យូទ័រ និងភាសាអង់គ្លេស${D}`),
    sub("ឯកសារភ្ជាប់"),
    bullet("ពាក្យសុំ និងប្រវត្តិរូបសង្ខេប (CV) ព្រមរូបថត ៤×៦"),
    bullet("ច្បាប់ចម្លងសញ្ញាបត្រ និងអត្តសញ្ញាណប័ណ្ណ"),
    sub("ការដាក់ពាក្យ"),
    body(`បេក្ខជនត្រូវដាក់ពាក្យ ចាប់ពីថ្ងៃចេញសេចក្ដីជូនដំណឹងនេះ រហូតដល់ថ្ងៃទី........ ខែ............ ឆ្នាំ.......... នៅ${DD} ឬតាមអ៊ីមែល ${D}។ សម្រាប់ព័ត៌មានបន្ថែម សូមទាក់ទងលេខ ${D}។`),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature(["ប្រធាននាយកដ្ឋាន / នាយក"]),
  ], [logoTopLeft()]]);

/* ───────── Business ───────── */

const businessHeader = (title: string, en: string, numberLabel: string): WorkspaceBlock =>
  table(
    [[
      "",
      `<span style="color: rgb(180, 83, 9)"><b>ក្រុមហ៊ុន ${D}</b></span><br>អាសយដ្ឋាន៖ ${D}<br>ទូរស័ព្ទ៖ ${D} · VATTIN: ${D}`,
      `<b>${title}</b><br><b>${en}</b><br>${numberLabel}<br>កាលបរិច្ឆេទ៖ ....../....../20....`,
    ]],
    { borderless: true, widths: [0.75, 2.2, 1.45], style: { fontFamily: KANTUMRUY, fontSize: 13, spacingAfter: 10 } },
  );
const businessLogo = () => pic("logo-placeholder-square", ML, MT, 0.1);
const totals = (cols: number): (string | TableCell)[][] => [
  [{ html: "<b>សរុប / Sub-total</b>", colspan: cols - 1, header: true }, ...Array.from({ length: cols - 2 }, () => ({ html: "", covered: true })), "............"],
  [{ html: "<b>អាករលើតម្លៃបន្ថែម ១០% / VAT 10%</b>", colspan: cols - 1 }, ...Array.from({ length: cols - 2 }, () => ({ html: "", covered: true })), "............"],
  [{ html: "<b>សរុបរួម / Grand total</b>", colspan: cols - 1, header: true }, ...Array.from({ length: cols - 2 }, () => ({ html: "", covered: true })), "<b>............</b>"],
];
const itemRows = (n: number) => Array.from({ length: n }, (_, i) => [String.fromCharCode(0x17e1 + i), DD, "......", "......", "......"]);
const ITEMS_HEAD = ["ល.រ<br>No.", "បរិយាយមុខទំនិញ<br>Description", "បរិមាណ<br>Qty", "ថ្លៃឯកតា<br>Unit price", "ថ្លៃទំនិញ<br>Amount"];

/** A quotation (សម្រង់តម្លៃ) with VAT and validity. */
const quotation = (): WorkspaceContent =>
  docWith(A4, [[
    businessHeader("សម្រង់តម្លៃ", "QUOTATION", "លេខ / No.៖ QT-............"),
    body(`<b>ជូនចំពោះ / To:</b> ${DD}   <b>ទូរស័ព្ទ / Tel:</b> ${D}`, { fontFamily: KANTUMRUY, fontSize: 13.5 }),
    body(`<b>កម្មវត្ថុ / Subject:</b> ${DD}`, { fontFamily: KANTUMRUY, fontSize: 13.5, spacingAfter: 8 }),
    table([ITEMS_HEAD, ...itemRows(5), ...totals(5)], { header: true, widths: [0.55, 2.8, 0.75, 1.05, 1.15], style: { fontFamily: KANTUMRUY, fontSize: 13 } }),
    body(`<b>ទឹកប្រាក់ជាអក្សរ / Amount in words:</b> ${DD}`, { fontFamily: KANTUMRUY, fontSize: 13.5, spacingBefore: 4 }),
    note(`<b>លក្ខខណ្ឌ / Terms:</b> សម្រង់តម្លៃនេះមានសុពលភាព ...... ថ្ងៃ។ ការទូទាត់៖ ${D}។ ការដឹកជញ្ជូន៖ ${D}។`, { fontFamily: KANTUMRUY, color: "#475569" }),
    signaturesSideBySide(["អតិថិជន / Customer", "អ្នកលក់ / Authorised signature"]),
  ], [businessLogo()]]);

/** A cash receipt (បង្កាន់ដៃទទួលប្រាក់). */
const receipt = (): WorkspaceContent =>
  docWith(A4, [[
    businessHeader("បង្កាន់ដៃទទួលប្រាក់", "RECEIPT", "លេខ / No.៖ RC-............"),
    table(
      [
        ["បានទទួលពី / Received from", DD],
        ["ចំនួនទឹកប្រាក់ / Amount", "...................... USD  /  ...................... ៛"],
        ["ទឹកប្រាក់ជាអក្សរ / In words", DD],
        ["សម្រាប់ / For", DD],
        ["ទូទាត់តាម / Paid by", "☐ សាច់ប្រាក់ / Cash   ☐ ផ្ទេរតាមធនាគារ / Bank transfer   ☐ KHQR"],
      ],
      { headerColumn: true, widths: [1.6, 3.4], style: { fontFamily: KANTUMRUY, fontSize: 13.5 } },
    ),
    signaturesSideBySide(["អ្នកប្រគល់ / Payer", "អ្នកទទួល / Received by"]),
  ], [businessLogo()]]);

/** A purchase order (លិខិតបញ្ជាទិញ). */
const purchaseOrder = (): WorkspaceContent =>
  docWith(A4, [[
    businessHeader("លិខិតបញ្ជាទិញ", "PURCHASE ORDER", "លេខ / No.៖ PO-............"),
    table(
      [[`<b>អ្នកផ្គត់ផ្គង់ / Supplier</b><br>${D}<br>${D}`, `<b>ដឹកជញ្ជូនទៅ / Deliver to</b><br>${D}<br>ថ្ងៃដឹកជញ្ជូន / Delivery date៖ ${D}`]],
      { widths: [1, 1], style: { fontFamily: KANTUMRUY, fontSize: 13, spacingAfter: 8 } },
    ),
    table([ITEMS_HEAD, ...itemRows(5), ...totals(5)], { header: true, widths: [0.55, 2.8, 0.75, 1.05, 1.15], style: { fontFamily: KANTUMRUY, fontSize: 13 } }),
    note(`<b>លក្ខខណ្ឌទូទាត់ / Payment terms:</b> ${D}`, { fontFamily: KANTUMRUY, color: "#475569", spacingBefore: 4 }),
    signaturesSideBySide(["រៀបចំដោយ / Prepared by", "អនុម័តដោយ / Approved by"]),
  ], [businessLogo()]]);

/** A restaurant menu or price list in Khmer and English. */
const menu = (): WorkspaceContent => {
  const section = (km: string, en: string) => [
    moul(`${km} · <span style="color: rgb(120, 113, 108)">${en}</span>`, { fontSize: 16, align: "left", color: "#9F1D20", spacingBefore: 8, spacingAfter: 2 }),
    table(
      Array.from({ length: 4 }, () => [`<b>${D}</b><br><span style="color: rgb(120, 113, 108)">${D}</span>`, "$ ......<br>...... ៛"]),
      { borderless: true, widths: [4, 1], style: { fontSize: 14, spacingAfter: 2 } },
    ),
  ];
  return docWith(A4, [[
    gap(96),
    moul(`ភោជនីយដ្ឋាន${D}`, { fontSize: 24, color: "#9F1D20" }),
    body("MENU · មុខម្ហូប", { align: "center", fontFamily: KANTUMRUY, fontSize: 14, fontWeight: 700, letterSpacing: 10, color: "#78716C", spacingAfter: 4 }),
    ...section("ម្ហូបខ្មែរ", "Khmer dishes"),
    ...section("ភេសជ្ជៈ", "Drinks"),
    ...section("បង្អែម", "Desserts"),
    body(`<b>អាសយដ្ឋាន / Address:</b> ${D} · <b>ទូរស័ព្ទ / Tel:</b> ${D}`, { align: "center", fontFamily: KANTUMRUY, fontSize: 12.5, color: "#57534E", spacingBefore: 8 }),
  ], [pic("logo-placeholder-round", 0.5 - 0.05, MT, 0.1), pic("kbach-corner-tl", 0.02, 0.015, 0.12, { fill: "#9F1D20" }), pic("kbach-corner-tr", 1 - 0.02 - 0.12, 0.015, 0.12, { fill: "#9F1D20" })]]);
};

/* ───────── Publishing ───────── */

/** A newsletter front page (ព្រឹត្តិបត្រព័ត៌មាន): masthead, issue line, lead story, contents. */
const newsletter = (): WorkspaceContent =>
  docWith(A4, [[
    moul("ព្រឹត្តិបត្រព័ត៌មាន", { fontSize: 30, align: "left", color: "#1E3A8A", indent: 104, spacingBefore: 2 }),
    body(`${D} NEWSLETTER · ភាគ ...... · ខែ............ ឆ្នាំ.......... · ភ្នំពេញ`, { fontFamily: KANTUMRUY, fontSize: 12.5, fontWeight: 600, color: "#475569", indent: 104, spacingAfter: 24 }),
    body("", { fontSize: 2, spacingAfter: 0 }),
    moul(`${DD}`, { fontSize: 20, align: "left", color: "#111827", spacingBefore: 6 }),
    body(`<span style="color: rgb(159, 29, 32)"><b>${DD}</b></span>`, { fontSize: 15, spacingAfter: 6 }),
    gap(150),
    note(`រូបភាព៖ ${D}`, { color: "#64748B", spacingAfter: 6 }),
    table(
      [[LINE + LINE + LINE, `${LINE + LINE}<br><br><b>ក្នុងលេខនេះ</b><br>${D} ...... ទំព័រ ២<br>${D} ...... ទំព័រ ៣<br>${D} ...... ទំព័រ ៤`]],
      { borderless: true, widths: [1, 1], style: { fontSize: 14, lineHeight: 1.8 } },
    ),
  ], [
    pic("logo-placeholder-round", ML, MT, 0.1),
    pic("divider-double", ML, 0.165, 1 - 2 * ML, { h: 0.008, stretch: true, fill: "#1E3A8A" }),
    pic("image-placeholder", ML, 0.228, 1 - 2 * ML, { h: 0.13 }),
  ]]);

/* ───────── The list ───────── */

export const COMMUNITY_TEMPLATES: DocTemplate[] = [
  { id: "kathen", category: "ceremony", style: "royal-gold", name: { km: "សំបុត្របុណ្យកឋិនទាន", en: "Kathen invitation" }, desc: { km: "វត្ត កម្មវិធីបុណ្យតាមថ្ងៃ អ្នកផ្ដើមបុណ្យ និងពរជ័យ", en: "Pagoda, programme by day, organisers and blessing" }, build: styled("royal-gold", kathen) },
  { id: "funeral", category: "ceremony", style: "official-state", name: { km: "ដំណឹងមរណភាព", en: "Funeral announcement" }, desc: { km: "រូបថត ដំណឹងរបស់គ្រួសារ និងកម្មវិធីបុណ្យឈាបនកិច្ច", en: "Photo, the family’s notice and the funeral programme" }, build: styled("official-state", funeral) },
  { id: "housewarming", category: "ceremony", style: "ceremonial-crimson", name: { km: "ពិធីឡើងគេហដ្ឋានថ្មី", en: "Housewarming invitation" }, desc: { km: "ម្ចាស់ផ្ទះ អាសយដ្ឋាន និងកម្មវិធីសូត្រមន្ត", en: "Hosts, address and the monks’ blessing programme" }, build: styled("ceremonial-crimson", housewarming) },
  { id: "congratulation", category: "ceremony", style: "official-state", name: { km: "លិខិតអបអរសាទរ", en: "Letter of congratulation" }, desc: { km: "ស្លាកសញ្ញា អបអរសាទរ និងពុទ្ធពរបួនប្រការ", en: "Logo, congratulations and the four blessings" }, build: styled("official-state", congratulation) },
  { id: "condolence", category: "ceremony", style: "official-state", name: { km: "សារលិខិតរំលែកទុក្ខ", en: "Letter of condolence" }, desc: { km: "ជូនចំពោះក្រុមគ្រួសារនៃសព ព្រមការចូលរួមរំលែកទុក្ខ", en: "To the bereaved family, with sympathy" }, build: styled("official-state", condolence) },
  { id: "appeal", category: "ceremony", style: "official-state", name: { km: "សេចក្ដីអំពាវនាវ", en: "Appeal for donations" }, desc: { km: "ក្បាលលិខិតសមាគម ថវិកា របៀបបរិច្ចាគ និងអំណរគុណ", en: "Association letterhead, budget, how to give and thanks" }, build: styled("official-state", appeal) },

  { id: "mou", category: "agreement", style: "official-state", name: { km: "អនុស្សរណៈនៃការយោគយល់គ្នា", en: "Memorandum of understanding" }, desc: { km: "គម្របស្លាកសញ្ញាពីរ បុព្វកថា ប្រការ និងហត្ថលេខាភាគីទាំងពីរ (២ទំព័រ)", en: "Two-logo cover, recitals, articles and both signatures (2 pages)" }, build: styled("official-state", mou) },
  { id: "employment-contract", category: "agreement", style: "official-state", name: { km: "កិច្ចសន្យាការងារ", en: "Employment contract" }, desc: { km: "តាមច្បាប់ការងារ៖ សាកល្បង ប្រាក់ឈ្នួល ម៉ោង ច្បាប់ឈប់ និងការបញ្ចប់ (២ទំព័រ)", en: "Per the Labour Law: probation, pay, hours, leave and termination (2 pages)" }, build: styled("official-state", employmentContract) },

  { id: "cv", category: "career", style: "official-state", name: { km: "ប្រវត្តិរូបសង្ខេប (CV)", en: "Curriculum vitae" }, desc: { km: "រូបថត ព័ត៌មានផ្ទាល់ខ្លួន គ្រួសារ ការសិក្សា បទពិសោធន៍ និងភាសា", en: "Photo, personal and family details, education, experience, languages" }, build: styled("official-state", cv) },
  { id: "leave-request", category: "career", style: "official-state", name: { km: "ពាក្យសុំច្បាប់ឈប់សម្រាក", en: "Leave request" }, desc: { km: "ប្រភេទច្បាប់ រយៈពេល អ្នកជំនួស និងការអនុម័ត", en: "Type of leave, dates, cover and approvals" }, build: styled("official-state", leaveRequest) },
  { id: "work-certificate", category: "career", style: "official-state", name: { km: "លិខិតបញ្ជាក់ការងារ", en: "Employment certificate" }, desc: { km: "តួនាទី និងរយៈពេលបម្រើការងារ (មាត្រា ៩៣ ច្បាប់ការងារ)", en: "Job held and dates of service (Labour Law, art. 93)" }, build: styled("official-state", workCertificate) },
  { id: "recruitment", category: "career", style: "official-state", name: { km: "សេចក្ដីជូនដំណឹងជ្រើសរើសបុគ្គលិក", en: "Recruitment announcement" }, desc: { km: "មុខតំណែង លក្ខខណ្ឌ ឯកសារ និងថ្ងៃផុតកំណត់", en: "Positions, requirements, documents and deadline" }, build: styled("official-state", recruitment) },
  { id: "training-certificate", category: "career", style: "official-state", name: { km: "វិញ្ញាបនបត្របញ្ជាក់ការសិក្សា", en: "Training certificate" }, desc: { km: "ផ្ដេក ស៊ុមវិញ្ញាបនបត្រ ទ្វេភាសា ត្រារង្វាន់ និងហត្ថលេខា", en: "Landscape, certificate frame, bilingual, award seal and signature" }, build: styled("official-state", trainingCertificate) },
  { id: "appreciation", category: "career", style: "ministry-kbach", name: { km: "លិខិតថ្លែងអំណរគុណ", en: "Certificate of appreciation" }, desc: { km: "ផ្ដេក ស៊ុមក្បាច់ សម្រាប់សប្បុរសជន ដៃគូ ឬអ្នកស្ម័គ្រចិត្ត", en: "Landscape Kbach frame for donors, partners or volunteers" }, build: styled("ministry-kbach", appreciation) },

  { id: "quotation", category: "business", style: "modern-corporate", name: { km: "សម្រង់តម្លៃ", en: "Quotation" }, desc: { km: "ក្បាលក្រុមហ៊ុន តារាងទ្វេភាសា អាករ ១០% និងសុពលភាព", en: "Company header, bilingual items, 10% VAT and validity" }, build: styled("modern-corporate", quotation) },
  { id: "receipt", category: "business", style: "modern-corporate", name: { km: "បង្កាន់ដៃទទួលប្រាក់", en: "Receipt" }, desc: { km: "បានទទួលពី ចំនួនទឹកប្រាក់ (USD / ៛) ជាអក្សរ និងហត្ថលេខា", en: "Received from, amount (USD / riel), in words and signatures" }, build: styled("modern-corporate", receipt) },
  { id: "purchase-order", category: "business", style: "modern-corporate", name: { km: "លិខិតបញ្ជាទិញ", en: "Purchase order" }, desc: { km: "អ្នកផ្គត់ផ្គង់ ការដឹកជញ្ជូន មុខទំនិញ និងការអនុម័ត", en: "Supplier, delivery, items and approval" }, build: styled("modern-corporate", purchaseOrder) },
  { id: "menu", category: "business", style: "modern-corporate", name: { km: "មុខម្ហូប / តារាងតម្លៃ", en: "Menu / price list" }, desc: { km: "ខ្មែរ-អង់គ្លេស តាមប្រភេទ តម្លៃ USD និងរៀល", en: "Khmer and English by section, USD and riel prices" }, build: styled("modern-corporate", menu) },

  { id: "newsletter", category: "publishing", style: "modern-corporate", name: { km: "ព្រឹត្តិបត្រព័ត៌មាន", en: "Newsletter" }, desc: { km: "ក្បាលព្រឹត្តិបត្រ ភាគ អត្ថបទចម្បង រូបភាព និងមាតិកា", en: "Masthead, issue line, lead story, picture and contents" }, build: styled("modern-corporate", newsletter) },
];
