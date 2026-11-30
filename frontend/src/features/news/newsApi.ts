import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { API_BASE, authHeaders } from "../../config/api";

/** A stored news story, as /api/news/briefing lists it (see backend/services/news_store.py). */
export interface NewsStory {
  /** sha256 of the story's link. */
  id: string;
  title: string;
  url: string;
  source: string;
  published_at: string;
  region: string;
  language?: string;
  readable?: boolean;
  excerpt?: string;
}

/** The latest stories, for the chat box's "@" menu (the News panel loads its own, by date). */
export const newsApi = createApi({
  reducerPath: "newsApi",
  baseQuery: fetchBaseQuery({
    baseUrl: `${API_BASE}/api/news`,
    prepareHeaders: (headers) => {
      for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
      return headers;
    },
  }),
  endpoints: (b) => ({
    latestNews: b.query<NewsStory[], void>({
      query: () => "/briefing",
      transformResponse: (body: { stories?: NewsStory[] }) => (body.stories ?? []).filter((s) => !!s.id),
    }),
  }),
});

export const { useLatestNewsQuery } = newsApi;
