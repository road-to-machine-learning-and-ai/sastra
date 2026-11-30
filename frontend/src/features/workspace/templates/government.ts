/**
 * Government, diplomatic and institutional templates, laid out from published Cambodian examples:
 * ministry letters (logo above the ministry's name, motto top centre, "ជម្រាបមក" block, ចម្លងជូន),
 * English letters and press releases (no lunar date), the Foreign Ministry's note verbale, agendas,
 * strategy covers, a partners' logo strip and the national exam header.
 *
 * Emblems, logos and seals are placeholders: no real coat of arms, ministry logo or seal ships with
 * the app. An institution replaces them with its own (Replace picture → My pictures).
 */
import type { Shape, WorkspaceBlock, WorkspaceContent } from "../types";
import {
  A4, addressee, body, bullet, D, dates, DD, docTitle, docWith, gap, KANTUMRUY, LINE, ML, moul, motto, MT, note, office, pic,
  recipients, SERIF, signature, sub, subject, table,
} from "./kit";
import type { DocTemplate } from "./catalog";
import { applyDocStyle } from "../styles/docStyles";

const styled = (style: Parameters<typeof applyDocStyle>[1], build: () => WorkspaceContent) => () => applyDocStyle(build(), style);

const LOGO_W = 0.11;
const logoTopLeft = () => pic("logo-placeholder-round", ML, MT, LOGO_W);
/** The ministry's name (and number) under a top-left logo. */
const ministryUnderLogo = (lines: string[], ref?: string): WorkspaceBlock[] => {
  const out = office(lines, ref);
  out[0] = { ...out[0], style: { ...out[0].style, spacingBefore: 18 } };
  return out;
};
/** "ចម្លងជូន៖" (copies to), bottom left. */
const copiesTo = (lines: string[]) => recipients(lines).map((b, i) => (i === 0 ? { ...b, html: "<u>ចម្លងជូន៖</u>" } : b));

/** English letterhead: logo and ministry name on the left, the kingdom and motto in the centre. */
const englishHead = (ref: string): WorkspaceBlock[] => [
  body("KINGDOM OF CAMBODIA", { align: "center", fontFamily: SERIF, fontSize: 15, fontWeight: 700, letterSpacing: 4, spacingAfter: 0 }),
  body("NATION RELIGION KING", { align: "center", fontFamily: SERIF, fontSize: 13.5, fontWeight: 700, letterSpacing: 4, spacingAfter: 0 }),
  body("❧❀☙", { align: "center", fontSize: 13, lineHeight: 1.2, spacingAfter: 4 }),
  body(`MINISTRY OF ${D}`, { align: "left", fontFamily: SERIF, fontSize: 13, fontWeight: 700, letterSpacing: 2, spacingBefore: 18, spacingAfter: 0 }),
  body(ref, { align: "left", fontFamily: SERIF, fontSize: 13, spacingAfter: 8 }),
];
const EN = { fontFamily: SERIF, fontSize: 14.5, lineHeight: 1.6, align: "left" as const };
const enBody = (html: string, extra: Parameters<typeof body>[1] = {}) => body(html, { ...EN, ...extra });

/* ───────── Letters ───────── */

/** A minister's letter: logo and ministry name top left, the "ជម្រាបមក" block, subject and references. */
const ministryLetter = (): WorkspaceContent =>
  docWith(A4, [[
    ...motto(),
    ...ministryUnderLogo([`ក្រសួង${D}`], "លេខ៖ ......../២៥ .........."),
    moul(`រដ្ឋមន្ត្រីក្រសួង${D}`, { fontSize: 15.5, spacingBefore: 4 }),
    moul("<u>ជម្រាបមក</u>", { fontSize: 14.5 }),
    moul(`ឯកឧត្តម / លោកជំទាវ ${DD}`, { fontSize: 15.5, spacingAfter: 8 }),
    subject("កម្មវត្ថុ៖", LINE),
    subject("យោង៖", `- ${DD}<br>- ${DD}`, true),
    body(`សេចក្ដីដូចមានចែងក្នុងកម្មវត្ថុ និងយោងខាងលើ ខ្ញុំសូមជម្រាបជូន ឯកឧត្តម / លោកជំទាវ ជ្រាបថា៖ ${LINE}${LINE}`),
    body(LINE + LINE),
    body("អាស្រ័យហេតុដូចបានជម្រាបជូនខាងលើ សូម ឯកឧត្តម / លោកជំទាវ ជ្រាប និងពិនិត្យសម្រេចតាមការគួរ។"),
    body("សូម ឯកឧត្តម / លោកជំទាវ មេត្តាទទួលនូវការគោរពដ៏ខ្ពង់ខ្ពស់ពីខ្ញុំ។"),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature(["រដ្ឋមន្ត្រី"]),
    ...copiesTo(["ទីស្ដីការគណៈរដ្ឋមន្ត្រី «ដើម្បីជ្រាប»", "ខុទ្ទកាល័យរដ្ឋមន្ត្រី", "ឯកសារ-កាលប្បវត្តិ"]),
  ], [logoTopLeft()]]);

/** An English letter from a ministry (no lunar date; signed “Yours sincerely”). */
const englishLetter = (): WorkspaceContent =>
  docWith(A4, [[
    ...englishHead("Nº: ......../25 .........."),
    body(`<b>${DD}</b>`, { align: "center", fontFamily: SERIF, fontSize: 16, spacingBefore: 6, spacingAfter: 0 }),
    body("Phnom Penh, ...... .................. 20....", { align: "center", fontFamily: SERIF, fontSize: 14, spacingAfter: 10 }),
    enBody(`Dear ${D},`),
    enBody(`I am writing to ${LINE}`),
    enBody(LINE + LINE),
    enBody(`I would be grateful if you could ${LINE}`),
    enBody("Please accept the assurances of my highest consideration."),
    body("Yours sincerely,", { align: "right", fontFamily: SERIF, fontSize: 14.5, spacingBefore: 8, spacingAfter: 70 }),
    body(`<b>${D}</b><br>Minister`, { align: "right", fontFamily: SERIF, fontSize: 14.5 }),
  ], [logoTopLeft()]]);

/** A press release issued twice: the Khmer version (page 1) and the English version (page 2). */
const pressReleaseBilingual = (): WorkspaceContent =>
  docWith(A4,
    [[
      ...motto(),
      ...ministryUnderLogo([`ក្រសួង${D}`]),
      docTitle("សេចក្ដីប្រកាសព័ត៌មាន", { fontSize: 21 }),
      moul("ស្ដីពី", { fontSize: 15.5 }),
      moul(DD, { fontSize: 15.5, spacingAfter: 8 }),
      body(`ក្រសួង${D} មានកិត្តិយសសូមជម្រាបជូនសាធារណជនជ្រាបថា ${LINE}${LINE}`),
      body(LINE + LINE + LINE),
      body(`សម្រាប់ព័ត៌មានបន្ថែម សូមទាក់ទង${D} ទូរស័ព្ទ ${D}។`),
      ...dates("រាជធានីភ្នំពេញ"),
    ], [logoTopLeft()]],
    [[
      ...englishHead(""),
      body("Phnom Penh, ...... .................. 20....", { align: "right", fontFamily: SERIF, fontSize: 14, spacingAfter: 8 }),
      body("<b>PRESS RELEASE</b>", { align: "center", fontFamily: SERIF, fontSize: 18, letterSpacing: 4, spacingAfter: 0 }),
      body(`<b>on ${DD}</b>`, { align: "center", fontFamily: SERIF, fontSize: 15, spacingAfter: 10 }),
      enBody(`The Ministry of ${D} is pleased to inform the public that ${LINE}`),
      enBody(LINE + LINE + LINE),
      enBody(`For further information, please contact ${D}, tel. ${D}.`),
    ], [logoTopLeft()]],
  );

/** A note verbale from the Ministry of Foreign Affairs to an embassy (third person; sealed, not signed). */
const noteVerbale = (): WorkspaceContent =>
  docWith(A4, [[
    gap(82),
    body("KINGDOM OF CAMBODIA", { align: "center", fontFamily: SERIF, fontSize: 14, fontWeight: 700, letterSpacing: 4, spacingAfter: 0 }),
    body("NATION RELIGION KING", { align: "center", fontFamily: SERIF, fontSize: 13, fontWeight: 700, letterSpacing: 4, spacingAfter: 0 }),
    body("❧❀☙", { align: "center", fontSize: 13, lineHeight: 1.2, spacingAfter: 6 }),
    body("MINISTRY OF FOREIGN AFFAIRS<br>AND INTERNATIONAL COOPERATION", { align: "left", fontFamily: SERIF, fontSize: 12.5, fontWeight: 700, letterSpacing: 1, spacingAfter: 0 }),
    body("No: ........ MFA.IC/..........", { align: "left", fontFamily: SERIF, fontSize: 13, spacingAfter: 12 }),
    enBody(`The Ministry of Foreign Affairs and International Cooperation of the Kingdom of Cambodia presents its compliments to the Embassy of ${D} in Phnom Penh and, with reference to ${DD}, has the honour to inform the Embassy as follows:`, { indent: 0 }),
    enBody(`1. ${LINE}`, { indent: 24 }),
    enBody(`2. ${LINE}`, { indent: 24 }),
    enBody(`The Ministry of Foreign Affairs and International Cooperation avails itself of this opportunity to renew to the Embassy of ${D} in Phnom Penh the assurances of its highest consideration.`),
    body("Phnom Penh, ...... .................. 20....", { align: "right", fontFamily: SERIF, fontSize: 14, spacingBefore: 14, spacingAfter: 90 }),
    body(`<u>Embassy of ${D}</u><br><u>Phnom Penh</u>`, { align: "left", fontFamily: SERIF, fontSize: 13.5 }),
  ], [pic("logo-placeholder-round", 0.5 - 0.05, MT, 0.1), pic("seal-placeholder", 1 - ML - 0.17, 0.6, 0.15)]]);

/** A mission order (លិខិតបញ្ជាបេសកកម្ម): who travels, where, why, how and who pays. */
const missionOrder = (): WorkspaceContent =>
  docWith(A4, [[
    ...motto(),
    ...ministryUnderLogo([`ក្រសួង${D}`], "លេខ៖ ......../២៥ .........."),
    docTitle("លិខិតបញ្ជាបេសកកម្ម", { fontSize: 21 }),
    moul(`រដ្ឋមន្ត្រីក្រសួង${D}`, { fontSize: 15, spacingBefore: 4 }),
    subject("យោង៖", DD, true),
    moul("បញ្ជាឱ្យ", { fontSize: 16, spacingAfter: 4 }),
    table(
      [["ល.រ", "គោត្តនាម និងនាម", "ភេទ", "តួនាទី", "អង្គភាព"], ["១", D, "......", D, D], ["២", D, "......", D, D], ["៣", D, "......", D, D]],
      { header: true, widths: [0.5, 2, 0.6, 1.6, 1.6] },
    ),
    body(`<b>ធ្វើដំណើរទៅ៖</b> ${DD}`),
    body(`<b>កម្មវត្ថុបេសកកម្ម៖</b> ${LINE}`),
    body("<b>រយៈពេល៖</b> ចាប់ពីថ្ងៃទី........ ខែ............ ឆ្នាំ.......... ដល់ថ្ងៃទី........ ខែ............ ឆ្នាំ.......... (...... ថ្ងៃ)"),
    body(`<b>មធ្យោបាយធ្វើដំណើរ៖</b> ${D} ស្លាកលេខ ${D}`),
    body(`<b>ការចំណាយ៖</b> ${DD}`),
    body("សូមអាជ្ញាធរពាក់ព័ន្ធ មេត្តាជួយសម្រួលដល់មន្ត្រីបេសកកម្មខាងលើ ក្នុងការបំពេញភារកិច្ចឱ្យបានសម្រេច។", { spacingBefore: 4 }),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature(["រដ្ឋមន្ត្រី"], { gap: 60 }),
    table([["<b>ទិដ្ឋាការមកដល់</b><br>ថ្ងៃទី........<br><br>", "<b>ទិដ្ឋាការចាកចេញ</b><br>ថ្ងៃទី........<br><br>"]], { widths: [1, 1], style: { fontSize: 13, align: "center", spacingBefore: 4 } }),
  ], [logoTopLeft()]]);

/** An attestation (លិខិតបញ្ជាក់) that someone is an official serving in a unit. */
const attestation = (): WorkspaceContent =>
  docWith(A4, [[
    ...motto(),
    ...ministryUnderLogo([`ក្រសួង${D}`, `នាយកដ្ឋាន${D}`], "លេខ៖ ......../២៥ .........."),
    docTitle("លិខិតបញ្ជាក់", { fontSize: 21 }),
    body(`ខ្ញុំបាទ / នាងខ្ញុំ ${D} ប្រធាននាយកដ្ឋាន${D} សូមបញ្ជាក់ថា៖`, { spacingBefore: 6 }),
    table(
      [["ឈ្មោះ", D], ["ភេទ", D], ["ថ្ងៃខែឆ្នាំកំណើត", D], ["អត្តលេខមន្ត្រី", D], ["តួនាទី", D], ["អង្គភាព", D], ["ចូលបម្រើការងារ", "ថ្ងៃទី........ ខែ............ ឆ្នាំ.........."]],
      { headerColumn: true, widths: [1.4, 3] },
    ),
    body(`ពិតជាមន្ត្រីរាជការ កំពុងបម្រើការងារនៅ${D} ពិតប្រាកដមែន។`, { spacingBefore: 4 }),
    body("លិខិតបញ្ជាក់នេះ ចេញជូនសាមីខ្លួន ដើម្បីប្រើប្រាស់តាមការដែលអាចប្រើបាន។"),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature(["ប្រធាននាយកដ្ឋាន"]),
  ], [logoTopLeft()]]);

/** A transmittal letter (លិខិតបញ្ជូន): what is sent and what is asked. */
const transmittal = (): WorkspaceContent =>
  docWith(A4, [[
    ...motto(),
    ...ministryUnderLogo([`ក្រសួង${D}`, `នាយកដ្ឋាន${D}`], "លេខ៖ ......../២៥ .........."),
    docTitle("លិខិតបញ្ជូន", { fontSize: 21 }),
    ...addressee("សូមគោរពជូន", `ឯកឧត្តម / លោកជំទាវ ${DD}`),
    table(
      [
        ["ល.រ", "ឈ្មោះ / បរិយាយឯកសារ", "ចំនួន", "សម្គាល់"],
        ["១", DD, "...... ច្បាប់", "សូមពិនិត្យ និងសម្រេច"],
        ["២", DD, "...... ច្បាប់", "ជូនជ្រាបជាព័ត៌មាន"],
        ["៣", DD, "...... ច្បាប់", D],
      ],
      { header: true, widths: [0.5, 2.9, 1, 1.7] },
    ),
    body("សូម ឯកឧត្តម / លោកជំទាវ មេត្តាទទួល និងពិនិត្យ ដោយក្ដីអនុគ្រោះ។", { spacingBefore: 4 }),
    ...dates("រាជធានីភ្នំពេញ"),
    ...signature(["ប្រធាននាយកដ្ឋាន"]),
  ], [logoTopLeft()]]);

/* ───────── Events ───────── */

/** An official speech: the honorific address in rank order, the welcome, the blessing. */
const speech = (): WorkspaceContent =>
  docWith(A4, [[
    moul(`សុន្ទរកថា${D}`, { fontSize: 19 }),
    moul(`ក្នុងពិធី${DD}`, { fontSize: 16 }),
    body(`${D} ថ្ងៃទី........ ខែ............ ឆ្នាំ..........`, { align: "center", fontSize: 14, spacingAfter: 10 }),
    body("<b>សូមក្រាបថ្វាយបង្គំ</b>", { align: "left", spacingAfter: 0 }),
    ...["ព្រះតេជព្រះគុណ ព្រះថេរានុត្ថេរៈគ្រប់ព្រះអង្គ", `ឯកឧត្តម ${D} ${D}`, `តំណាងស្ថានទូត និងអង្គការ${D}`, "ឯកឧត្តម លោកជំទាវ អ្នកឧកញ៉ា លោក លោកស្រី អ្នកនាងកញ្ញា ជាទីមេត្រី!"].map((line) =>
      body(line, { align: "left", indent: 36, spacingAfter: 0 })),
    body(`ជាបឋម ខ្ញុំសូមគោរព និងស្វាគមន៍យ៉ាងកក់ក្ដៅបំផុត ចំពោះវត្តមានរបស់ ឯកឧត្តម លោកជំទាវ លោក លោកស្រី នៅក្នុងពិធី${DD} នាពេលនេះ។`, { spacingBefore: 10 }),
    body(LINE + LINE + LINE),
    body(LINE + LINE + LINE),
    body(`មុននឹងបញ្ចប់ ខ្ញុំសូមថ្លែងអំណរគុណ${D} ហើយសូមប្រសិទ្ធិពរជ័យ សិរីមង្គល វិបុលសុខ និងពុទ្ធពរទាំងបួនប្រការ គឺ អាយុ វណ្ណៈ សុខៈ ពលៈ ជូនចំពោះ ឯកឧត្តម លោកជំទាវ លោក លោកស្រី ទាំងអស់ កុំបីឃ្លៀងឃ្លាតឡើយ៕`),
  ]]);

/** A workshop or meeting agenda: event, venue and date, then time | topic | speaker. */
const agenda = (): WorkspaceContent => {
  const band = (text: string) => [{ html: `<b>${text}</b>`, colspan: 3, header: true }, { html: "", covered: true }, { html: "", covered: true }];
  return docWith(A4, [[
    moul(`សិក្ខាសាលាស្ដីពី${DD}`, { fontSize: 18 }),
    moul(DD, { fontSize: 15 }),
    body(`${D} រាជធានីភ្នំពេញ ថ្ងៃទី........ ខែ............ ឆ្នាំ..........`, { align: "center", fontSize: 14 }),
    moul("<u>របៀបវារៈ</u>", { fontSize: 16, spacingBefore: 6, spacingAfter: 6 }),
    table(
      [
        ["ពេលវេលា", "ប្រធានបទ", "អ្នកសម្របសម្រួល / វាគ្មិន"],
        ["៨:០០ - ៨:៣០", "ចុះឈ្មោះអ្នកចូលរួម", "ក្រុមការងាររដ្ឋបាល"],
        ["៨:៣០ - ៨:៣៥", "គោរពភ្លេងជាតិនៃព្រះរាជាណាចក្រកម្ពុជា", "ទាំងអស់គ្នា"],
        ["៨:៣៥ - ៨:៤៥", "សុន្ទរកថាស្វាគមន៍", `<b>${D}</b><br>${D}`],
        ["៨:៤៥ - ៩:០០", "សុន្ទរកថាបើក", `<b>${D}</b><br>${D}`],
        band(`វគ្គទី ១៖ ${DD}`),
        ["៩:០០ - ១០:០០", DD, D],
        band("១០:០០ - ១០:១៥ សម្រាកពិសាអាហារសម្រន់"),
        band(`វគ្គទី ២៖ ${DD}`),
        ["១០:១៥ - ១១:១៥", DD, D],
        ["១១:១៥ - ១១:៤៥", "សំណួរ និងចម្លើយ", D],
        ["១១:៤៥ - ១២:០០", "សុន្ទរកថាបិទ", `<b>${D}</b><br>${D}`],
        ["១២:០០", "ពិសាអាហារថ្ងៃត្រង់", "ទាំងអស់គ្នា"],
      ],
      { header: true, widths: [1.1, 2.8, 1.9], style: { fontSize: 13.5 } },
    ),
    note("<b>សម្គាល់៖</b> យើងខ្ញុំសូមរក្សាសិទ្ធិក្នុងការកែប្រែកម្មវិធីខាងលើ ប្រសិនបើមានករណីចាំបាច់!", { spacingBefore: 4 }),
  ]]);
};

/* ───────── Covers and briefs ───────── */

/** A strategy or report cover: emblem, motto, institution, flag, title, years, place and month. */
const reportCover = (): WorkspaceContent =>
  docWith(A4, [[
    gap(92),
    moul("ព្រះរាជាណាចក្រកម្ពុជា", { fontSize: 18, color: "#1E3A8A" }),
    moul("ជាតិ សាសនា ព្រះមហាក្សត្រ", { fontSize: 16, color: "#1E3A8A" }),
    body("❧❀☙", { align: "center", fontSize: 14, lineHeight: 1.2, color: "#1E3A8A", spacingAfter: 10 }),
    // Room for the flag (a picture over this gap), then the title.
    moul(`ក្រសួង / ស្ថាប័ន${D}`, { fontSize: 16, spacingAfter: 250 }),
    docTitle(`យុទ្ធសាស្ត្រ / ផែនការ${DD}`, { fontSize: 24, color: "#1E3A8A", spacingBefore: 6 }),
    moul("ឆ្នាំ២០២... - ២០២...", { fontSize: 18, color: "#1E3A8A", spacingAfter: 150 }),
    moul("រាជធានីភ្នំពេញ ខែ............ ឆ្នាំ..........", { fontSize: 15 }),
  ], [pic("logo-placeholder-round", 0.5 - 0.06, MT, 0.12), pic("flag-cambodia", 0.5 - 0.2, 0.275, 0.4)]]);

/** A project brief with the implementing and supporting partners' logos in one strip. */
const projectBrief = (): WorkspaceContent => {
  const w = 0.12;
  const y = MT + 0.03;
  const logos: Shape[] = [
    pic("logo-placeholder-round", ML + 0.01, y, w),
    pic("logo-placeholder-round", ML + 0.29, y, w),
    pic("logo-placeholder-round", ML + 0.29 + 0.15, y, w),
    pic("logo-placeholder-round", ML + 0.29 + 0.3, y, w),
  ];
  return docWith(A4, [[
    table(
      [["អនុវត្តដោយ / Implemented by", "គាំទ្រដោយ / Supported by"]],
      { borderless: true, widths: [1, 2.55], style: { fontFamily: KANTUMRUY, fontSize: 11.5, color: "#64748B", spacingAfter: 0 } },
    ),
    gap(104),
    body("", { fontSize: 2 }),
    moul(`គម្រោង${DD}`, { fontSize: 20, color: "#065F46", spacingBefore: 4 }),
    body(`<b>${DD} PROJECT</b>`, { align: "center", fontFamily: KANTUMRUY, fontSize: 14, letterSpacing: 4, color: "#475569", spacingAfter: 8 }),
    table([["រយៈពេល / Duration", "២០... – ២០..."], ["ថវិកា / Budget", "...................... USD"], ["តំបន់គោលដៅ / Target areas", D]], { headerColumn: true, widths: [1.5, 3] }),
    sub("១. សាវតា / Background"),
    body(LINE + LINE),
    sub("២. គោលបំណង / Objectives"),
    bullet(LINE), bullet(LINE),
    sub("៣. សកម្មភាពចម្បង / Main activities"),
    table([["សកម្មភាព / Activity", "លទ្ធផល / Result", "ពេលវេលា / When"], [D, D, D], [D, D, D], [D, D, D]], { header: true, widths: [2, 2, 1] }),
    sub("៤. ទំនាក់ទំនង / Contact"),
    body(`${D} · ${D} · ${D}`),
  ], logos]);
};

/** The national exam header (MoEYS): room and desk numbers, candidate details, secret code and tear-off line. */
const examPaper = (): WorkspaceContent =>
  docWith(A4, [[
    table(
      [[
        `<b>ក្រសួងអប់រំ យុវជន និងកីឡា</b><br><b>ការប្រឡង${D}</b><br>សម័យប្រឡង៖ ${D}<br>មណ្ឌលប្រឡង៖ ${D}`,
        `លេខបន្ទប់៖ ......<br>លេខតុ៖ ......<br><br>ហត្ថលេខាអនុរក្ស៖ ......`,
      ]],
      { borderless: true, widths: [2, 1.2], style: { fontSize: 13.5, spacingAfter: 4 } },
    ),
    table(
      [[`នាមត្រកូល និងនាមខ្លួន៖ ${D}<br>ថ្ងៃខែឆ្នាំកំណើត៖ ${D}<br>ហត្ថលេខា៖ ......`, "<b>អក្សរសម្ងាត់</b><br><br>"]],
      { widths: [3, 1], style: { fontSize: 13.5, spacingAfter: 2 } },
    ),
    note("• បេក្ខជនមិនត្រូវធ្វើសញ្ញាសម្គាល់អ្វីមួយនៅលើក្រដាសប្រឡងឡើយ។ ក្រដាសប្រឡងណាដែលមានសម្គាល់ នឹងត្រូវបានពិន្ទុសូន្យ។<br>• បេក្ខជនមិនត្រូវចម្លងប្រធានវិញ្ញាសាដាក់លើក្រដាសប្រឡងជាដាច់ខាត។", { fontSize: 12 }),
    body("✂ - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -", { fontSize: 13, color: "#64748B", spacingBefore: 2, spacingAfter: 4 }),
    table([["", "<b>អក្សរសម្ងាត់</b><br><br>"]], { borderless: false, widths: [3, 1], style: { fontSize: 13 } }),
    moul(`វិញ្ញាសា៖ ${D}`, { fontSize: 16, spacingBefore: 4 }),
    body("រយៈពេល៖ ...... នាទី   ·   ពិន្ទុ៖ ......", { align: "center", fontSize: 14, spacingAfter: 8 }),
    body("<b>ប្រធាន៖</b>", { fontSize: 14.5 }),
    body(`<b>I.</b> ${LINE} (...... ពិន្ទុ)`),
    body(`<b>II.</b> ${LINE} (...... ពិន្ទុ)`),
    body(`<b>III.</b> ${LINE} (...... ពិន្ទុ)`),
  ]]);

export const GOVERNMENT_TEMPLATES: DocTemplate[] = [
  { id: "ministry-letter", category: "office", style: "official-state", name: { km: "លិខិតក្រសួង (មានស្លាកសញ្ញា)", en: "Ministry letter with logo" }, desc: { km: "ស្លាកសញ្ញាលើឈ្មោះក្រសួង «ជម្រាបមក» កម្មវត្ថុ យោង និងចម្លងជូន", en: "Logo above the ministry’s name, “ជម្រាបមក”, subject, references and copies" }, build: styled("official-state", ministryLetter) },
  { id: "english-letter", category: "office", style: "official-state", name: { km: "លិខិតផ្លូវការជាភាសាអង់គ្លេស", en: "Official letter in English" }, desc: { km: "KINGDOM OF CAMBODIA, Nº, Phnom Penh, Dear… និង Yours sincerely", en: "Kingdom of Cambodia header, Nº, Phnom Penh date, Dear… and Yours sincerely" }, build: styled("official-state", englishLetter) },
  { id: "press-release-bilingual", category: "office", style: "official-state", name: { km: "សេចក្ដីប្រកាសព័ត៌មានទ្វេភាសា", en: "Bilingual press release" }, desc: { km: "ច្បាប់ខ្មែរ និងច្បាប់អង់គ្លេស ដាច់ដោយឡែក (២ទំព័រ)", en: "A Khmer and an English version, each complete (2 pages)" }, build: styled("official-state", pressReleaseBilingual) },
  { id: "note-verbale", category: "office", style: "official-state", name: { km: "កំណត់ទូត (Note verbale)", en: "Note verbale" }, desc: { km: "ក្រសួងការបរទេសជូនស្ថានទូត៖ ពាក្យគួរសមតាមទម្លាប់ការទូត និងត្រា", en: "Foreign Ministry to an embassy: diplomatic formulas and seal" }, build: styled("official-state", noteVerbale) },
  { id: "mission-order", category: "office", style: "official-state", name: { km: "លិខិតបញ្ជាបេសកកម្ម", en: "Mission order" }, desc: { km: "មន្ត្រីបេសកកម្ម គោលដៅ រយៈពេល មធ្យោបាយ ការចំណាយ និងទិដ្ឋាការ", en: "Staff on mission, destination, dates, transport, costs and visas" }, build: styled("official-state", missionOrder) },
  { id: "attestation", category: "office", style: "official-state", name: { km: "លិខិតបញ្ជាក់", en: "Attestation" }, desc: { km: "បញ្ជាក់ថាជាមន្ត្រីបម្រើការងារ ព្រមអត្តលេខ និងតួនាទី", en: "Confirms someone serves as an official, with ID number and post" }, build: styled("official-state", attestation) },
  { id: "transmittal", category: "office", style: "official-state", name: { km: "លិខិតបញ្ជូន", en: "Transmittal letter" }, desc: { km: "តារាងឯកសារបញ្ជូន ចំនួន និងសំណើ", en: "Table of documents sent, copies and what is asked" }, build: styled("official-state", transmittal) },
  { id: "speech", category: "office", style: "official-state", name: { km: "សុន្ទរកថា", en: "Official speech" }, desc: { km: "ការគោរពតាមឋានៈ ការស្វាគមន៍ ខ្លឹមសារ និងពុទ្ធពរ", en: "Address in order of rank, welcome, body and blessings" }, build: styled("official-state", speech) },
  { id: "agenda", category: "office", style: "official-state", name: { km: "របៀបវារៈ", en: "Agenda" }, desc: { km: "ពេលវេលា ប្រធានបទ វាគ្មិន វគ្គ និងការសម្រាក", en: "Times, topics, speakers, sessions and breaks" }, build: styled("official-state", agenda) },
  { id: "report-cover", category: "publishing", style: "official-state", name: { km: "គម្របយុទ្ធសាស្ត្រ / របាយការណ៍", en: "Strategy or report cover" }, desc: { km: "និមិត្តសញ្ញា បាវចនា ស្ថាប័ន ទង់ជាតិ ចំណងជើង និងឆ្នាំ", en: "Emblem, motto, institution, flag, title and years" }, build: styled("official-state", reportCover) },
  { id: "project-brief", category: "publishing", style: "modern-corporate", name: { km: "សេចក្ដីសង្ខេបគម្រោង", en: "Project brief with partner logos" }, desc: { km: "ស្លាកសញ្ញាអ្នកអនុវត្ត និងដៃគូ សាវតា គោលបំណង និងសកម្មភាព", en: "Implementing and supporting partners’ logos, background, aims, activities" }, build: styled("modern-corporate", projectBrief) },
  { id: "exam-paper", category: "publishing", style: "official-state", name: { km: "វិញ្ញាសាប្រឡង", en: "Exam paper" }, desc: { km: "ក្បាលវិញ្ញាសា លេខបន្ទប់ អក្សរសម្ងាត់ និងបន្ទាត់កាត់", en: "Exam header, room and desk, secret code and tear-off line" }, build: styled("official-state", examPaper) },
];
