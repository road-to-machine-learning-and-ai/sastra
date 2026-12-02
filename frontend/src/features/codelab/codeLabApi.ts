import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { API_BASE, authHeaders } from "../../config/api";
import { streamSse, type LessonLanguage, type StreamResult } from "../learning/learningApi";

export interface CodeFile {
  path: string;
  content: string;
}

/** A practice task for a lesson: the learner's code passes when every check in `tests` does. */
export interface Exercise {
  language: "python" | "javascript";
  title: string;
  /** Markdown, in the learner's language. */
  task: string;
  starter: string;
  solution: string;
  /** Python asserts, or JavaScript check(condition, message) calls. */
  tests: string;
  hint: string;
}

export interface CodeProject {
  id: string;
  title: string;
  files: CodeFile[];
  major: string | null;
  topic: string | null;
  exercise: Exercise | null;
  created_at: number;
  updated_at: number;
}

export interface ProjectSummary {
  id: string;
  title: string;
  major: string | null;
  topic: string | null;
  has_exercise: boolean;
  files: number;
  updated_at: number;
}

export interface NewProject {
  title: string;
  files: CodeFile[];
  major?: string;
  topic?: string;
  exercise?: Exercise;
}

/** Client for /api/code (see backend/routes/code_lab.py). */
export const codeLabApi = createApi({
  reducerPath: "codeLabApi",
  baseQuery: fetchBaseQuery({
    baseUrl: `${API_BASE}/api/code`,
    prepareHeaders: (headers) => {
      for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
      return headers;
    },
  }),
  tagTypes: ["Projects"],
  endpoints: (b) => ({
    listProjects: b.query<ProjectSummary[], { major?: string; topic?: string } | void>({
      query: (q) => ({ url: "/projects", params: q ?? undefined }),
      providesTags: ["Projects"],
    }),
    // Not cached between visits: the editor keeps its own copy while it's open.
    getProject: b.query<CodeProject, string>({ query: (id) => `/projects/${encodeURIComponent(id)}`, keepUnusedDataFor: 0 }),
    createProject: b.mutation<CodeProject, NewProject>({
      query: (body) => ({ url: "/projects", method: "POST", body }),
      invalidatesTags: ["Projects"],
    }),
    updateProject: b.mutation<CodeProject, { id: string; title?: string; files?: CodeFile[] }>({
      query: ({ id, ...body }) => ({ url: `/projects/${encodeURIComponent(id)}`, method: "PUT", body }),
      invalidatesTags: ["Projects"],
    }),
    deleteProject: b.mutation<void, string>({
      query: (id) => ({ url: `/projects/${encodeURIComponent(id)}`, method: "DELETE" }),
      invalidatesTags: ["Projects"],
    }),
    getExercise: b.mutation<{ exercise: Exercise | null }, { major: string; topic: string; language: LessonLanguage }>({
      query: (body) => ({ url: "/exercise", method: "POST", body }),
    }),
  }),
});

export const {
  useListProjectsQuery,
  useGetProjectQuery,
  useCreateProjectMutation,
  useUpdateProjectMutation,
  useDeleteProjectMutation,
  useGetExerciseMutation,
} = codeLabApi;

export interface HelpRequest {
  files: CodeFile[];
  active: string;
  output: string;
  question: string;
  history: { role: "user" | "assistant"; content: string }[];
  project?: string;
  language: LessonLanguage;
}

/** Sastra AI's help with the learner's code, streamed as it's written. */
export function streamHelp(body: HelpRequest, onText: (text: string) => void, signal?: AbortSignal): Promise<StreamResult> {
  return streamSse(`${API_BASE}/api/code/help`, body as unknown as Record<string, unknown>, onText, signal);
}

/** The error message the API sent, if any. */
export function apiError(e: unknown): string | null {
  const data = (e as { data?: { detail?: unknown } } | undefined)?.data;
  return typeof data?.detail === "string" ? data.detail : null;
}
