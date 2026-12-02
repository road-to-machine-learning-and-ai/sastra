/** Messages between the Code Lab and the workers that run Python and JavaScript. */
import type { CodeFile } from "./codeLabApi";

export interface RunRequest {
  files: CodeFile[];
  entry: string;
  /** Lines the program reads with input(). */
  stdin: string;
  /** An exercise's checks, run after the learner's code. */
  tests?: string;
}

export type OutputKind = "out" | "err" | "info" | "in";

export interface CheckResult {
  ok: boolean;
  /** The check's code (Python), if known. */
  check?: string;
  message: string;
}

export type WorkerMessage =
  | { type: "output"; kind: OutputKind; text: string }
  | { type: "status"; status: "loading" | "running" }
  | { type: "done"; ok: boolean; error?: string; checks?: CheckResult[] };
