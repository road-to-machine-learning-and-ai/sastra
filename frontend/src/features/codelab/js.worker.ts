/// <reference lib="webworker" />
/**
 * Runs the learner's JavaScript away from the page: console output goes back to the Code Lab, and
 * an exercise's check(condition, message) calls are collected. A fresh worker runs each program.
 */
import { inspect } from "./inspect";
import type { CheckResult, RunRequest, WorkerMessage } from "./protocol";

const post = (m: WorkerMessage) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (...args: string[]) => (...a: unknown[]) => Promise<unknown>;
// new Function puts two lines of its own before the code ("(async function anonymous(…" and ") {").
const HEADER_LINES = 2;

function describe(err: unknown, entry: string): string {
  if (!(err instanceof Error)) return `Uncaught ${inspect(err)}`;
  const where = err.stack?.match(new RegExp(`${entry.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:(\\d+):(\\d+)`));
  const line = where ? Number(where[1]) - HEADER_LINES : 0;
  return `${err.name}: ${err.message}${line > 0 ? ` (${entry}, line ${line})` : ""}`;
}

self.onmessage = async (e: MessageEvent<RunRequest>) => {
  const { files, entry, tests } = e.data;
  const write = (kind: "out" | "err") => (...args: unknown[]) => post({ type: "output", kind, text: args.map((a) => inspect(a)).join(" ") + "\n" });
  const console = {
    log: write("out"), info: write("out"), debug: write("out"), warn: write("err"), error: write("err"),
    table: write("out"), dir: write("out"),
  };
  const checks: CheckResult[] = [];
  const check = (condition: unknown, message?: unknown) => {
    checks.push({ ok: !!condition, message: String(message ?? "") });
  };
  const code = files.find((f) => f.path === entry)?.content ?? "";
  const body = tests ? `${code}\n;\n${tests}` : code;
  post({ type: "status", status: "running" });
  let error: string | undefined;
  try {
    await new AsyncFunction("console", "check", `${body}\n//# sourceURL=${entry}`)(console, check);
  } catch (err) {
    error = describe(err, entry);
    post({ type: "output", kind: "err", text: `${error}\n` });
  }
  if (tests && error) checks.push({ ok: false, message: error });
  post({ type: "done", ok: !error, error, checks: tests ? checks : undefined });
};
