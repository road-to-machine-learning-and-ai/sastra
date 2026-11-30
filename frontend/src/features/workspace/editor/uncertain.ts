/**
 * Words the OCR wasn't sure it read correctly (`block.uncertain`), highlighted in the editor
 * with the CSS Custom Highlight API: nothing is added to the text, so editing, saving and
 * exports are unaffected. Browsers without the API still get the count and "Next" button.
 */
import type { WorkspaceBlock, WorkspaceContent } from "../types";

const HIGHLIGHT = "ocr-uncertain";

type HighlightRegistry = { set(name: string, value: unknown): void; delete(name: string): void };

/** Ranges covering every occurrence of the words in `root`'s text (across inline tags). */
export function findTextRanges(root: HTMLElement, words: string[]): Range[] {
  const nodes: Text[] = [];
  const starts: number[] = [];
  let text = "";
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    starts.push(text.length);
    nodes.push(n as Text);
    text += (n as Text).data;
  }
  const at = (offset: number): [Text, number] => {
    let i = nodes.length - 1;
    while (i > 0 && starts[i] > offset) i--;
    return [nodes[i], offset - starts[i]];
  };
  const ranges: Range[] = [];
  for (const word of words) {
    if (!word) continue;
    for (let i = text.indexOf(word); i !== -1; i = text.indexOf(word, i + word.length)) {
      const [startNode, startOffset] = at(i);
      const [endNode, endOffset] = at(i + word.length - 1);
      const range = document.createRange();
      range.setStart(startNode, startOffset);
      range.setEnd(endNode, endOffset + 1);
      ranges.push(range);
    }
  }
  return ranges;
}

export function setUncertainHighlight(ranges: Range[]): void {
  const registry = (globalThis.CSS as unknown as { highlights?: HighlightRegistry } | undefined)?.highlights;
  const Highlight = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
  if (!registry || !Highlight) return;
  if (ranges.length) registry.set(HIGHLIGHT, new Highlight(...ranges));
  else registry.delete(HIGHLIGHT);
}

/** Blocks that still have words to check, in document order. */
export function blocksToCheck(content: WorkspaceContent | null): WorkspaceBlock[] {
  return content?.pages.flatMap((p) => p.blocks.filter((b) => b.uncertain?.length)) ?? [];
}

/** After an edit: forget the words that are no longer in the text (the user corrected them). */
export function keepPresent(uncertain: string[] | undefined, text: string): string[] | undefined {
  if (!uncertain?.length) return uncertain;
  const left = uncertain.filter((w) => text.includes(w));
  return left.length ? left : undefined;
}
