import { useSyncExternalStore } from "react";

/**
 * Tiny hash router: #/ (chat), #/files, #/files/<folderId>, #/edit/<fileId>.
 * Hash URLs survive a refresh and work behind any static server (nginx, Vite)
 * without extra rewrite rules, and the browser's Back button just works.
 */
export type Route =
  | { name: "chat" }
  | { name: "files"; folderId?: string }
  | { name: "edit"; fileId: string };

const ID = /^[A-Za-z0-9_-]{1,64}$/;

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "files") {
    return parts[1] && ID.test(parts[1]) ? { name: "files", folderId: parts[1] } : { name: "files" };
  }
  if (parts[0] === "edit" && parts[1] && ID.test(parts[1])) return { name: "edit", fileId: parts[1] };
  return { name: "chat" };
}

export function routeToHash(route: Route): string {
  if (route.name === "files") return route.folderId ? `#/files/${route.folderId}` : "#/files";
  if (route.name === "edit") return `#/edit/${route.fileId}`;
  return "#/";
}

export function navigate(route: Route) {
  const hash = routeToHash(route);
  if (window.location.hash !== hash) window.location.hash = hash;
}

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

const getHash = () => window.location.hash;

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, getHash, () => "");
  return parseHash(hash);
}

/** "{n} pages" → "3 pages" */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}
