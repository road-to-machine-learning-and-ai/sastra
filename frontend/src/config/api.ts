/**
 * API base URL.
 *
 * The app talks to the server it was loaded from ("" = same origin):
 * - Docker / production: nginx forwards /api and /generated to the backend.
 * - `npm run dev`: Vite forwards /api to the local backend (vite.config.ts).
 * Only an explicit public VITE_API_BASE (e.g. https://api.example.com, for a
 * frontend hosted separately from the backend) overrides that. A local value
 * such as http://localhost:8001 is ignored: guessing the backend's port broke
 * the Docker setup, where port 8001 isn't published.
 */

export const AUTH_TOKEN_KEY = "sastra_auth_token";

function isLocalHost(host: string): boolean {
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
    host.endsWith(".local")
  );
}

/** Pure resolution logic (see the comment at the top of this file). */
export function resolveApiBase(rawEnvBase: string | undefined): string {
  const envBase = (rawEnvBase ?? "").trim().replace(/\/+$/, "");
  if (!envBase) return "";
  try {
    return isLocalHost(new URL(envBase).hostname) ? "" : envBase;
  } catch {
    return ""; // unparseable: don't trust it
  }
}

export function getApiBase(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return resolveApiBase(env?.VITE_API_BASE);
}

export const API_BASE = getApiBase();

/** Headers for authenticated backend calls: adds `Authorization: Bearer <token>` when signed in. */
export function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  try {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    /* storage unavailable */
  }
  return headers;
}
