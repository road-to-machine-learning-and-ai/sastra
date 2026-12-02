import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { API_BASE, authHeaders } from "../../config/api";

/** One topic of a major's roadmap: a lesson when it has no children, an area when it has some. */
export interface RoadmapNode {
  id: string;
  en: string;
  km: string;
  children?: RoadmapNode[];
}

export interface Major {
  id: string;
  en: string;
  km: string;
  icon: string;
  /** Groups majors for the filters (see learning.categories). */
  category?: string;
  /** "code": its lessons can be practised in the Code Lab. */
  practice?: string;
  available: boolean;
  desc_en: string;
  desc_km: string;
  lessons: number;
}

export interface MajorDetail {
  major: Major;
  tree: RoadmapNode;
  /** Topics whose lesson is already written in this language (they open at once). */
  ready: string[];
}

export type LessonLanguage = "km" | "en" | "fr" | "zh";

/** A topic of a ready major, with where it sits (for the chat box's "@" menu). */
export interface TopicEntry {
  major: Major;
  node: RoadmapNode;
  /** From the major's root to the topic, both included. */
  path: RoadmapNode[];
  /** Its lesson is already written in the asked language. */
  ready: boolean;
}

/** Client for /api/learn (see backend/routes/learning.py). */
export const learningApi = createApi({
  reducerPath: "learningApi",
  baseQuery: fetchBaseQuery({
    baseUrl: `${API_BASE}/api/learn`,
    prepareHeaders: (headers) => {
      for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
      return headers;
    },
  }),
  tagTypes: ["Major"],
  endpoints: (b) => ({
    listMajors: b.query<Major[], void>({ query: () => "/majors" }),
    getMajor: b.query<MajorDetail, { id: string; language: LessonLanguage }>({
      query: ({ id, language }) => `/majors/${encodeURIComponent(id)}?language=${language}`,
      providesTags: (_r, _e, { id }) => [{ type: "Major", id }],
    }),
    /** Every topic of every ready major, in study order. */
    listTopics: b.query<TopicEntry[], LessonLanguage>({
      async queryFn(language, _api, _extra, fetchWithBQ) {
        const majors = await fetchWithBQ("/majors");
        if (majors.error) return { error: majors.error };
        const ready = (majors.data as Major[]).filter((m) => m.available);
        const details = await Promise.all(ready.map((m) => fetchWithBQ(`/majors/${encodeURIComponent(m.id)}?language=${language}`)));
        const topics: TopicEntry[] = [];
        for (const d of details) {
          if (d.error) return { error: d.error };
          const { major, tree, ready: written } = d.data as MajorDetail;
          const done = new Set(written);
          const walk = (node: RoadmapNode, path: RoadmapNode[]) => {
            for (const child of node.children ?? []) {
              const here = [...path, child];
              topics.push({ major, node: child, path: here, ready: done.has(child.id) });
              walk(child, here);
            }
          };
          walk(tree, [tree]);
        }
        return { data: topics };
      },
      providesTags: ["Major"],
    }),
  }),
});

export const { useListMajorsQuery, useGetMajorQuery, useListTopicsQuery } = learningApi;

export interface StreamResult {
  cached?: boolean;
  error?: string;
}

/**
 * POST to /api/learn/lesson or /api/learn/ask and pass the text on as it arrives.
 * Resolves when the server says it's done (or sends an error); rejects on a network failure.
 */
export function streamLearning(
  path: "lesson" | "ask",
  body: Record<string, unknown>,
  onText: (text: string) => void,
  signal?: AbortSignal,
): Promise<StreamResult> {
  return streamSse(`${API_BASE}/api/learn/${path}`, body, onText, signal);
}

/** POST `body` to an endpoint that answers with server-sent `data: {content | done | error}` events. */
export async function streamSse(
  url: string,
  body: Record<string, unknown>,
  onText: (text: string) => void,
  signal?: AbortSignal,
): Promise<StreamResult> {
  const res = await fetch(url, {
    method: "POST",
    headers: { ...authHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    let detail = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (typeof data?.detail === "string") detail = data.detail;
    } catch {
      /* not JSON */
    }
    return { error: detail };
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: StreamResult = {};
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let cut = buffer.indexOf("\n");
    while (cut >= 0) {
      const line = buffer.slice(0, cut).trim();
      buffer = buffer.slice(cut + 1);
      if (line.startsWith("data: ")) {
        try {
          const event = JSON.parse(line.slice(6));
          if (typeof event.content === "string") onText(event.content);
          if (event.error) result = { error: String(event.error) };
          if (event.done) result = { cached: !!event.cached };
        } catch {
          /* a partial line: wait for the rest */
        }
      }
      cut = buffer.indexOf("\n");
    }
  }
  return result;
}
