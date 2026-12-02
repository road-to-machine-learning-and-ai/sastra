/// <reference lib="webworker" />
/**
 * Runs the learner's Python with Pyodide (CPython compiled to WebAssembly), loaded from the CDN
 * the first time and kept for the next runs. The project's files are written to a folder so one
 * file can import another; input() reads the lines from the Input tab.
 */
import type { CheckResult, OutputKind, RunRequest, WorkerMessage } from "./protocol";

const PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.29.5/full/";
const FOLDER = "/home/pyodide/project";

const post = (m: WorkerMessage) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

// The Code Lab's helpers, run once in Python after loading.
const HARNESS = `
import ast, json, os, shutil, sys, traceback

_sastra = {"g": {}}

def _sastra_reset(folder):
    for name, mod in list(sys.modules.items()):
        if (getattr(mod, "__file__", None) or "").startswith(folder):
            del sys.modules[name]
    os.chdir("/")  # a folder can't be removed while we're in it
    shutil.rmtree(folder, ignore_errors=True)
    os.makedirs(folder, exist_ok=True)
    for name in os.listdir(folder):  # anything rmtree couldn't remove
        path = os.path.join(folder, name)
        shutil.rmtree(path, ignore_errors=True) if os.path.isdir(path) else os.remove(path)
    os.chdir(folder)
    if folder not in sys.path:
        sys.path.insert(0, folder)

def _sastra_error(e):
    tb = e.__traceback__
    tb = tb.tb_next if tb is not None else None  # leave out the Code Lab's own frame
    return "".join(traceback.format_exception(type(e), e, tb)).replace("${FOLDER}/", "")

def _sastra_run(code, filename):
    g = {"__name__": "__main__", "__file__": filename}
    _sastra["g"] = g
    try:
        exec(compile(code, filename, "exec"), g)
    except SystemExit:
        pass
    except BaseException as e:
        return _sastra_error(e)
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
    return None

def _sastra_checks(src):
    g, results = _sastra["g"], []
    try:
        nodes = ast.parse(src).body
    except SyntaxError as e:
        return json.dumps([{"ok": False, "message": f"The checks couldn't be read: {e}"}])
    for node in nodes:
        text = ast.get_source_segment(src, node) or ""
        try:
            exec(compile(ast.Module([node], []), "<checks>", "exec"), g)
            results.append({"ok": True, "check": text, "message": ""})
        except AssertionError as e:
            results.append({"ok": False, "check": text, "message": str(e) or text})
        except BaseException as e:
            results.append({"ok": False, "check": text, "message": f"{type(e).__name__}: {e}"})
    return json.dumps(results)
`;

interface Pyodide {
  runPython(code: string): unknown;
  globals: { get(name: string): (...args: unknown[]) => unknown };
  FS: { writeFile(path: string, data: string): void };
  setStdout(o: { write: (buf: Uint8Array) => number }): void;
  setStderr(o: { write: (buf: Uint8Array) => number }): void;
  setStdin(o: { stdin: () => string | undefined }): void;
  loadPackagesFromImports(code: string, o?: { messageCallback?: (m: string) => void; errorCallback?: (m: string) => void }): Promise<unknown>;
}

let pyodide: Promise<Pyodide> | null = null;

function load(): Promise<Pyodide> {
  pyodide ??= (async () => {
    const mod = (await import(/* @vite-ignore */ `${PYODIDE_URL}pyodide.mjs`)) as { loadPyodide(o: { indexURL: string }): Promise<Pyodide> };
    const py = await mod.loadPyodide({ indexURL: PYODIDE_URL });
    py.runPython(HARNESS);
    return py;
  })();
  return pyodide;
}

const writer = (kind: OutputKind) => {
  const decoder = new TextDecoder();
  return {
    write(buf: Uint8Array) {
      post({ type: "output", kind, text: decoder.decode(buf, { stream: true }) });
      return buf.length;
    },
  };
};

self.onmessage = async (e: MessageEvent<RunRequest>) => {
  const { files, entry, stdin, tests } = e.data;
  try {
    if (!pyodide) post({ type: "status", status: "loading" });
    const py = await load();
    py.setStdout(writer("out"));
    py.setStderr(writer("err"));
    const lines = stdin.length ? stdin.replace(/\n$/, "").split("\n") : [];
    py.setStdin({
      stdin: () => {
        const line = lines.shift();
        if (line !== undefined) post({ type: "output", kind: "in", text: `${line}\n` });
        return line;
      },
    });
    py.globals.get("_sastra_reset")(FOLDER);
    for (const f of files) py.FS.writeFile(`${FOLDER}/${f.path}`, f.content);
    // numpy, pandas and the like are fetched the first time a program imports them.
    await py.loadPackagesFromImports(files.filter((f) => f.path.endsWith(".py")).map((f) => f.content).join("\n"), {
      messageCallback: (m) => post({ type: "output", kind: "info", text: `${m}\n` }),
      errorCallback: (m) => post({ type: "output", kind: "err", text: `${m}\n` }),
    });
    post({ type: "status", status: "running" });
    const code = files.find((f) => f.path === entry)?.content ?? "";
    const error = py.globals.get("_sastra_run")(code, entry) as string | undefined;
    if (error) post({ type: "output", kind: "err", text: error });
    let checks: CheckResult[] | undefined;
    if (tests) checks = JSON.parse(py.globals.get("_sastra_checks")(tests) as string) as CheckResult[];
    post({ type: "done", ok: !error, error: error ?? undefined, checks });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    post({ type: "output", kind: "err", text: `${message}\n` });
    post({ type: "done", ok: false, error: message });
  }
};
