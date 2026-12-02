import { useCallback, useState } from "react";

/**
 * What the learner has done, kept in this browser: the lessons marked done (per major), the topic
 * last opened in each major (for "Continue learning"), when each lesson was marked done (for the
 * weekly goal), and the weekly goal itself.
 */
const doneKey = (major: string) => `sastra_learning_done:${major}`;
const RECENT_KEY = "sastra_learning_recent";
const LOG_KEY = "sastra_learning_log";
const GOAL_KEY = "sastra_learning_goal";
const LOG_MAX = 500;

export interface Visit {
  topic: string;
  at: number;
}

export interface Completion {
  major: string;
  topic: string;
  at: number;
}

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: it lasts for this visit */
  }
}

export function readDone(major: string): Set<string> {
  const list = readJson(doneKey(major));
  return new Set(Array.isArray(list) ? list.filter((v): v is string => typeof v === "string") : []);
}

/** The topic last opened in each major. */
export function readRecent(): Record<string, Visit> {
  const raw = readJson(RECENT_KEY);
  const out: Record<string, Visit> = {};
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const [major, v] of Object.entries(raw as Record<string, unknown>)) {
      const visit = v as Partial<Visit> | null;
      if (visit && typeof visit.topic === "string" && typeof visit.at === "number") out[major] = { topic: visit.topic, at: visit.at };
    }
  }
  return out;
}

export function recordVisit(major: string, topic: string, at = Date.now()) {
  writeJson(RECENT_KEY, { ...readRecent(), [major]: { topic, at } });
}

export function readLog(): Completion[] {
  const raw = readJson(LOG_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (e): e is Completion => !!e && typeof e.major === "string" && typeof e.topic === "string" && typeof e.at === "number",
  );
}

/** Notes (or forgets) when a lesson was marked done. Safe to repeat: a lesson is logged once. */
function logCompletion(major: string, topic: string, done: boolean, at = Date.now()) {
  const rest = readLog().filter((e) => !(e.major === major && e.topic === topic));
  writeJson(LOG_KEY, (done ? [...rest, { major, topic, at }] : rest).slice(-LOG_MAX));
}

/** Midnight on the Monday of this week, local time. */
export function startOfWeek(now: Date = new Date()): number {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

export function lessonsThisWeek(log: Completion[] = readLog(), now: Date = new Date()): number {
  const from = startOfWeek(now);
  return log.filter((e) => e.at >= from).length;
}

/** Lessons a week the learner aims for, or null when no goal is set. */
export function readGoal(): number | null {
  const n = Number(readJson(GOAL_KEY));
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function saveGoal(goal: number | null) {
  try {
    if (goal) localStorage.setItem(GOAL_KEY, String(goal));
    else localStorage.removeItem(GOAL_KEY);
  } catch {
    /* storage unavailable: the goal lasts for this visit */
  }
}

export function useProgress(major: string) {
  const [done, setDone] = useState<Set<string>>(() => readDone(major));
  const toggle = useCallback(
    (id: string) => {
      setDone((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        writeJson(doneKey(major), [...next]);
        logCompletion(major, id, next.has(id));
        return next;
      });
    },
    [major],
  );
  return { done, toggle };
}
