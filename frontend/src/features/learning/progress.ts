import { useCallback, useState } from "react";

/** Lessons marked done, per major, kept in this browser. */
const key = (major: string) => `sastra_learning_done:${major}`;

function read(major: string): Set<string> {
  try {
    const raw = localStorage.getItem(key(major));
    const list = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((v): v is string => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

export function useProgress(major: string) {
  const [done, setDone] = useState<Set<string>>(() => read(major));
  const toggle = useCallback(
    (id: string) => {
      setDone((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        try {
          localStorage.setItem(key(major), JSON.stringify([...next]));
        } catch {
          /* storage unavailable: progress lasts for this visit */
        }
        return next;
      });
    },
    [major],
  );
  return { done, toggle };
}
