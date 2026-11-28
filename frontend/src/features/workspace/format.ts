import type { TranslationSchema } from "../../i18n/translations";
import type { BlockType } from "./types";

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** The API's unix-seconds timestamps as ISO strings (for formatConversationDate). */
export const toIso = (unixSeconds: number) => new Date(unixSeconds * 1000).toISOString();

export const typeLabel = (t: TranslationSchema["files"], type: BlockType) =>
  ({ title: t.typeTitle, heading: t.typeHeading, body: t.typeBody, caption: t.typeCaption, list_item: t.typeList, table: t.typeTable })[type];
