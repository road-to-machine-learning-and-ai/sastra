/**
 * Monaco, the editor inside VS Code, bundled with the app (not fetched from a CDN) with its
 * language workers: JavaScript gets IntelliSense, Python and the rest get highlighting.
 * Kept in its own module so the Code Lab's chunk is the only one that carries it.
 */
import Editor, { loader, type OnMount } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
import TsWorker from "monaco-editor/languages/features/typescript/ts.worker?worker";
import CssWorker from "monaco-editor/languages/features/css/css.worker?worker";
import HtmlWorker from "monaco-editor/languages/features/html/html.worker?worker";
import JsonWorker from "monaco-editor/languages/features/json/json.worker?worker";

self.MonacoEnvironment = {
  getWorker(_id: string, label: string) {
    if (label === "typescript" || label === "javascript") return new TsWorker();
    if (label === "css" || label === "scss" || label === "less") return new CssWorker();
    if (label === "html" || label === "handlebars" || label === "razor") return new HtmlWorker();
    if (label === "json") return new JsonWorker();
    return new EditorWorker();
  },
};
loader.config({ monaco });

let themed = false;
function defineThemes() {
  if (themed) return;
  themed = true;
  monaco.editor.defineTheme("sastra-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": "#111510",
      "editor.lineHighlightBackground": "#1A2018",
      "editorCursor.foreground": "#F5D061",
      "editorLineNumber.foreground": "#5C6658",
      "editorLineNumber.activeForeground": "#F5D061",
      "editor.selectionBackground": "#D4AF3740",
      "editorIndentGuide.background1": "#232A20",
    },
  });
  monaco.editor.defineTheme("sastra-light", {
    base: "vs",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": "#FFFFFF",
      "editor.lineHighlightBackground": "#F7F8F6",
      "editorCursor.foreground": "#A16207",
      "editorLineNumber.activeForeground": "#A16207",
      "editor.selectionBackground": "#D4AF3740",
    },
  });
}

export type CodeEditor = monaco.editor.IStandaloneCodeEditor;

export interface MonacoEditorProps {
  /** One model per path: each file keeps its own undo history. */
  path: string;
  value: string;
  language: string;
  dark: boolean;
  label: string;
  onChange(value: string): void;
  onCursor(line: number, column: number): void;
  /** Ctrl/Cmd+Enter and Ctrl/Cmd+S inside the editor. */
  onRun(): void;
  onSave(): void;
}

export default function MonacoEditor({ path, value, language, dark, label, onChange, onCursor, onRun, onSave }: MonacoEditorProps) {
  const mount: OnMount = (editor, m) => {
    editor.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.Enter, onRun);
    editor.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.KeyS, onSave);
    editor.onDidChangeCursorPosition((e) => onCursor(e.position.lineNumber, e.position.column));
    editor.focus();
  };
  const small = typeof window !== "undefined" && window.innerWidth < 768;
  return (
    <Editor
      path={path}
      value={value}
      language={language}
      theme={dark ? "sastra-dark" : "sastra-light"}
      beforeMount={defineThemes}
      onMount={mount}
      onChange={(v) => onChange(v ?? "")}
      loading={null}
      options={{
        ariaLabel: label,
        automaticLayout: true,
        fontFamily: "'JetBrains Mono', 'Fira Code', ui-monospace, monospace",
        fontSize: small ? 13 : 14,
        fontLigatures: true,
        minimap: { enabled: !small },
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        tabSize: language === "python" ? 4 : 2,
        renderWhitespace: "selection",
        bracketPairColorization: { enabled: true },
        stickyScroll: { enabled: false },
        fixedOverflowWidgets: true,
        padding: { top: 10 },
      }}
    />
  );
}
