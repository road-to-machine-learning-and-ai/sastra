/**
 * Code Lab files: names, languages, what "Run" does for each file, and the page the preview shows.
 * Projects are flat (no folders), like the server keeps them (backend/services/code_lab.py).
 */
import type { CodeFile } from "./codeLabApi";

export type Runner = "python" | "javascript" | "web";

export const EXTENSIONS = [".py", ".js", ".html", ".css", ".json", ".txt", ".md", ".csv"] as const;
const NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,59}$/;

export const extension = (path: string) => {
  const i = path.lastIndexOf(".");
  return i > 0 ? path.slice(i).toLowerCase() : "";
};

export const isValidName = (name: string) =>
  NAME.test(name) && !name.includes("..") && (EXTENSIONS as readonly string[]).includes(extension(name));

const LANGUAGES: Record<string, { monaco: string; name: string }> = {
  ".py": { monaco: "python", name: "Python" },
  ".js": { monaco: "javascript", name: "JavaScript" },
  ".html": { monaco: "html", name: "HTML" },
  ".css": { monaco: "css", name: "CSS" },
  ".json": { monaco: "json", name: "JSON" },
  ".md": { monaco: "markdown", name: "Markdown" },
  ".csv": { monaco: "plaintext", name: "CSV" },
  ".txt": { monaco: "plaintext", name: "Plain text" },
};

export const editorLanguage = (path: string) => LANGUAGES[extension(path)]?.monaco ?? "plaintext";
export const languageName = (path: string) => LANGUAGES[extension(path)]?.name ?? "Plain text";

const mentions = (html: string, file: string) =>
  new RegExp(`(?:src|href)\\s*=\\s*["'](?:\\./)?${file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`, "i").test(html);

/**
 * What Run does for the open file: Python and JavaScript run on their own, an HTML page opens in
 * the preview, and a script or style sheet a page uses opens that page. Null: nothing to run.
 */
export function runTarget(files: CodeFile[], active: string): { runner: Runner; entry: string } | null {
  const ext = extension(active);
  const pages = files.filter((f) => extension(f.path) === ".html");
  const pageUsing = pages.find((p) => mentions(p.content, active));
  if (ext === ".py") return { runner: "python", entry: active };
  if (ext === ".html") return { runner: "web", entry: active };
  if (ext === ".js") return pageUsing ? { runner: "web", entry: pageUsing.path } : { runner: "javascript", entry: active };
  if (ext === ".css") {
    const page = pageUsing ?? pages.find((p) => p.path.toLowerCase() === "index.html") ?? pages[0];
    return page ? { runner: "web", entry: page.path } : null;
  }
  return null;
}

/** Marks the preview's console messages, so the Code Lab can tell them from any other message. */
export const PREVIEW_MESSAGE = "__sastraPreview";

const BRIDGE = `<script>(()=>{const t=(a)=>{try{return typeof a==="string"?a:JSON.stringify(a)}catch(e){return String(a)}};` +
  `const s=(k,a)=>parent.postMessage({${PREVIEW_MESSAGE}:true,kind:k,text:a.map(t).join(" ")+"\\n"},"*");` +
  `["log","info","debug","warn","error"].forEach(k=>{const o=console[k];console[k]=(...a)=>{s(k==="warn"||k==="error"?"err":"out",a);o.apply(console,a)}});` +
  `addEventListener("error",e=>s("err",[e.message+(e.lineno?" (line "+e.lineno+")":"")]));` +
  `addEventListener("unhandledrejection",e=>s("err",["Unhandled promise rejection: "+((e.reason&&e.reason.message)||e.reason)]));})()</script>`;

/**
 * The page the preview shows: the project's own style sheets and scripts written into it (the
 * preview has no files to fetch them from), and its console output sent back to the Code Lab.
 */
export function buildPreview(files: CodeFile[], entry: string): string {
  const byName = new Map(files.map((f) => [f.path.toLowerCase(), f.content]));
  const local = (ref: string) => byName.get(ref.replace(/^\.\//, "").toLowerCase());
  let doc = byName.get(entry.toLowerCase()) ?? "";
  doc = doc.replace(/<link\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi, (tag, href: string) => {
    const css = /stylesheet/i.test(tag) ? local(href) : undefined;
    return css === undefined ? tag : `<style>\n${css.replace(/<\/style/gi, "<\\/style")}\n</style>`;
  });
  doc = doc.replace(/<script\b([^>]*?)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (tag, before: string, src: string, after: string) => {
    const js = local(src);
    return js === undefined ? tag : `<script${before}${after}>\n${js.replace(/<\/script/gi, "<\\/script")}\n</script>`;
  });
  if (/<head[^>]*>/i.test(doc)) return doc.replace(/<head[^>]*>/i, (head) => head + BRIDGE);
  if (/<html[^>]*>/i.test(doc)) return doc.replace(/<html[^>]*>/i, (html) => `${html}<head>${BRIDGE}</head>`);
  return BRIDGE + doc;
}

/** A name not taken yet: example.py, example-2.py, example-3.py… */
export function uniqueName(files: CodeFile[], wanted: string): string {
  const taken = new Set(files.map((f) => f.path.toLowerCase()));
  if (!taken.has(wanted.toLowerCase())) return wanted;
  const ext = extension(wanted);
  const stem = wanted.slice(0, wanted.length - ext.length);
  for (let n = 2; ; n++) {
    const name = `${stem}-${n}${ext}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
}

const SNIPPET_FILES: Record<string, string> = {
  python: "example.py", py: "example.py", python3: "example.py",
  javascript: "example.js", js: "example.js", node: "example.js",
  html: "index.html", css: "style.css",
};

/** The file a lesson's code example becomes in the Code Lab, or null when the Code Lab can't run it. */
export const fileForSnippet = (language: string): string | null => SNIPPET_FILES[language.toLowerCase()] ?? null;

/** The project's files with a lesson's example added (unless it's there already), and the example's file. */
export function addSnippet(files: CodeFile[], language: string, code: string): { files: CodeFile[]; path: string } {
  const same = files.find((f) => f.content.trim() === code.trim() && extension(f.path) === extension(fileForSnippet(language) ?? ""));
  if (same) return { files, path: same.path };
  const path = uniqueName(files, fileForSnippet(language) ?? "example.txt");
  return { files: [...files, { path, content: code.endsWith("\n") ? code : `${code}\n` }], path };
}

/** Remembers which file to show when a project opens (e.g. the example just added from a lesson). */
const openKey = (projectId: string) => `sastra_codelab_open:${projectId}`;

export function rememberOpenFile(projectId: string, path: string) {
  try {
    localStorage.setItem(openKey(projectId), path);
  } catch {
    /* storage unavailable: the project opens on its first file */
  }
}

export function openFileFor(projectId: string): string | null {
  try {
    return localStorage.getItem(openKey(projectId));
  } catch {
    return null;
  }
}
