/**
 * Raw HTML in an AI answer, turned into ordinary Markdown formatting instead of shown as tags.
 *
 * Markdown tables can't hold line breaks or lists, so models write `<br>` and `<ul><li>…</li></ul>`
 * inside table cells, and sometimes `<b>`/`<i>` elsewhere. react-markdown (rightly) never renders
 * raw HTML, so those tags appeared as text. This remark plugin rewrites them as Markdown nodes:
 *   <br>                    -> a line break
 *   <ul>/<ol> with <li>     -> "• " lines (inside a table cell or a paragraph)
 *   <b> <strong> / <i> <em> / <del> <s> <strike>  -> bold / italic / strikethrough
 *   </p>, </tr>, </div>     -> a line break;  </td>, </th> -> " · "
 * Every other tag is dropped and its text kept. No HTML is ever passed to the page, so nothing
 * here can run script or load anything. Code spans and code blocks aren't touched.
 */

interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
}

const TAG = /^<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)\b[^>]*?(\/?)\s*>$/;
const WRAPS: Record<string, string> = {
  b: "strong", strong: "strong",
  i: "emphasis", em: "emphasis",
  del: "delete", s: "delete", strike: "delete",
};
// Tags whose end starts a new line, and table-cell ends (in HTML tables written as text).
const BREAK_AFTER = new Set(["p", "tr", "div", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote"]);
const CELL_END = new Set(["td", "th"]);
// The content of these is never meant to be read.
const DROP_CONTENT = new Set(["script", "style", "iframe", "object", "embed", "template"]);

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };
const decode = (text: string) => text.replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, name: string) => ENTITIES[name]);

interface Tag { close: boolean; name: string }
function parseTag(value: string): Tag | null {
  const m = TAG.exec(value.trim());
  return m ? { close: m[1] === "/", name: m[2].toLowerCase() } : null;
}

const text = (value: string): MdNode => ({ type: "text", value });
const lineBreak = (): MdNode => ({ type: "break" });

/** Inline content with html tag nodes in it -> the same content as Markdown nodes. */
function convertPhrasing(nodes: MdNode[]): MdNode[] {
  const out: MdNode[] = [];
  const hasContent = () => out.some((n) => n.type !== "text" || (n.value ?? "").trim() !== "");
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.type !== "html") {
      if (node.children) node.children = convertPhrasing(node.children);
      out.push(node);
      continue;
    }
    const tag = parseTag(node.value ?? "");
    if (!tag) {
      out.push(text(node.value ?? "")); // not a single tag (e.g. a comment): keep it as text
      continue;
    }
    const { close, name } = tag;
    if (name === "br") {
      out.push(lineBreak());
    } else if (name === "li" && !close) {
      if (hasContent()) out.push(lineBreak());
      out.push(text("• "));
    } else if (BREAK_AFTER.has(name) && close) {
      if (hasContent()) out.push(lineBreak());
    } else if (CELL_END.has(name) && close) {
      out.push(text(" · "));
    } else if (!close && (WRAPS[name] || DROP_CONTENT.has(name))) {
      // Find the matching end tag among the following siblings.
      let depth = 0;
      let end = -1;
      for (let j = i + 1; j < nodes.length; j++) {
        const other = nodes[j].type === "html" ? parseTag(nodes[j].value ?? "") : null;
        if (other?.name !== name) continue;
        if (!other.close) depth++;
        else if (depth === 0) { end = j; break; }
        else depth--;
      }
      if (end === -1) continue; // an unclosed tag: just drop it
      const inner = nodes.slice(i + 1, end);
      if (WRAPS[name]) out.push({ type: WRAPS[name], children: convertPhrasing(inner) });
      i = end;
    }
    // Any other tag (ul, ol, span, u, sup, font, …) is dropped; its text stays.
  }
  // No line break at the very start or end of the content.
  while (out[0]?.type === "break") out.shift();
  while (out[out.length - 1]?.type === "break") out.pop();
  return out;
}

/** A block of raw HTML (on its own lines) -> its inline pieces: tags and decoded text. */
function splitBlockHtml(value: string): MdNode[] {
  return value
    .split(/(<[^>]+>)/)
    .filter((part) => part !== "")
    .map((part) => (part.startsWith("<") ? { type: "html", value: part } : text(decode(part.replace(/\s*\n\s*/g, " ")))));
}

function walk(node: MdNode): void {
  if (!node.children) return;
  const containsHtml = node.children.some((c) => c.type === "html");
  if (containsHtml && node.type !== "root" && node.type !== "list" && node.type !== "listItem"
      && node.type !== "blockquote" && node.type !== "table" && node.type !== "tableRow") {
    // Inline context: a paragraph, heading, table cell, emphasis, link…
    node.children = convertPhrasing(node.children);
  } else if (containsHtml) {
    // Block context: an HTML block becomes a paragraph of its converted content.
    node.children = node.children.flatMap((child) => {
      if (child.type !== "html") return [child];
      const children = convertPhrasing(splitBlockHtml(child.value ?? ""));
      return children.length ? [{ type: "paragraph", children }] : [];
    });
  }
  node.children.forEach(walk);
}

export default function remarkSafeHtml() {
  return (tree: MdNode) => walk(tree);
}
