/**
 * Runs a program in a worker, so a slow or endless program never freezes the page: Stop (or the
 * time limit) ends the worker. Python's worker is kept between runs (loading Python takes a while);
 * JavaScript gets a fresh one each time.
 */
import type { CheckResult, OutputKind, RunRequest, WorkerMessage } from "./protocol";

export interface RunResult {
  ok: boolean;
  error?: string;
  checks?: CheckResult[];
  stopped?: boolean;
  timedOut?: boolean;
  /** How long the program ran (not counting loading Python). */
  ms: number;
}

export interface RunHandle {
  done: Promise<RunResult>;
  stop(): void;
}

export interface RunEvents {
  output(kind: OutputKind, text: string): void;
  status(status: "loading" | "running"): void;
}

export const TIME_LIMIT_SECONDS = { python: 30, javascript: 10 } as const;
/** JavaScript's timers may still print a little after the program itself ends. */
const JS_LINGER_MS = 3000;

let python: Worker | null = null;
let lastJs: Worker | null = null;

export function runCode(runner: "python" | "javascript", req: RunRequest, on: RunEvents): RunHandle {
  lastJs?.terminate();
  const worker =
    runner === "python"
      ? (python ??= new Worker(new URL("./python.worker.ts", import.meta.url), { type: "module" }))
      : (lastJs = new Worker(new URL("./js.worker.ts", import.meta.url), { type: "module" }));
  const kill = () => {
    worker.terminate();
    if (worker === python) python = null;
    if (worker === lastJs) lastJs = null;
  };

  let settled = false;
  let started = performance.now();
  let limit: ReturnType<typeof setTimeout> | undefined;
  let finish!: (r: RunResult) => void;
  const done = new Promise<RunResult>((resolve) => (finish = resolve));

  const stopListening = () => {
    worker.removeEventListener("message", onMessage);
    worker.removeEventListener("error", onError);
  };
  const end = (r: Omit<RunResult, "ms">) => {
    if (settled) return;
    settled = true;
    clearTimeout(limit);
    finish({ ...r, ms: performance.now() - started });
    if (runner === "python") stopListening();
    else setTimeout(() => {
      stopListening();
      if (worker === lastJs) kill();
    }, JS_LINGER_MS);
  };
  function onMessage(e: MessageEvent<WorkerMessage>) {
    const m = e.data;
    if (m.type === "output") on.output(m.kind, m.text);
    else if (m.type === "status") {
      on.status(m.status);
      if (m.status === "running" && !settled) {
        started = performance.now();
        clearTimeout(limit);
        limit = setTimeout(() => {
          kill();
          end({ ok: false, timedOut: true });
        }, TIME_LIMIT_SECONDS[runner] * 1000);
      }
    } else end({ ok: m.ok, error: m.error, checks: m.checks });
  }
  function onError(e: ErrorEvent) {
    e.preventDefault();
    const error = e.message || "The program couldn't be started.";
    on.output("err", `${error}\n`);
    kill();
    end({ ok: false, error });
  }

  worker.addEventListener("message", onMessage);
  worker.addEventListener("error", onError);
  worker.postMessage(req);
  return {
    done,
    stop() {
      if (settled) return;
      kill();
      stopListening();
      end({ ok: false, stopped: true });
    },
  };
}
