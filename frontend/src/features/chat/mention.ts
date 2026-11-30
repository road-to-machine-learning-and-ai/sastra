/**
 * The "@…" being typed just before the caret, if any: where its "@" is and what follows it.
 * "@" counts at the start, after a space or punctuation, or straight after Khmer text — but not
 * inside an e-mail address like name@example.com.
 */
export function findMention(value: string, caret: number): { start: number; query: string } | null {
  const before = value.slice(0, caret);
  const m = /(?:^|[^A-Za-z0-9._%+-])@([^\s@]{0,40})$/.exec(before);
  if (!m) return null;
  return { start: caret - m[1].length - 1, query: m[1] };
}
