import { useSyncExternalStore } from "react";
import type { SettingsTab } from "../components/settings/types";

/**
 * Tiny hash router: #/ (chat), #/files, #/files/<folderId>, #/edit/<fileId>,
 * #/learn, #/learn/<major>, #/settings and #/settings/<tab>.
 * Hash URLs survive a refresh and work behind any static server (nginx, Vite)
 * without extra rewrite rules, and the browser's Back button just works.
 */
export type Route =
  | { name: "chat" }
  | { name: "files"; folderId?: string }
  | { name: "edit"; fileId: string }
  | { name: "learn"; major?: string }
  | { name: "settings"; tab?: SettingsTab };

const SETTINGS_TABS: readonly SettingsTab[] = ["general", "appearance", "provider", "account", "privacy"];
const isSettingsTab = (v: string | undefined): v is SettingsTab => !!v && (SETTINGS_TABS as readonly string[]).includes(v);

const ID = /^[A-Za-z0-9_-]{1,64}$/;

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "files") {
    return parts[1] && ID.test(parts[1]) ? { name: "files", folderId: parts[1] } : { name: "files" };
  }
  if (parts[0] === "edit" && parts[1] && ID.test(parts[1])) return { name: "edit", fileId: parts[1] };
  if (parts[0] === "learn") return parts[1] && ID.test(parts[1]) ? { name: "learn", major: parts[1] } : { name: "learn" };
  if (parts[0] === "settings") return isSettingsTab(parts[1]) ? { name: "settings", tab: parts[1] } : { name: "settings" };
  return { name: "chat" };
}

export function routeToHash(route: Route): string {
  if (route.name === "files") return route.folderId ? `#/files/${route.folderId}` : "#/files";
  if (route.name === "edit") return `#/edit/${route.fileId}`;
  if (route.name === "learn") return route.major ? `#/learn/${route.major}` : "#/learn";
  if (route.name === "settings") return route.tab && route.tab !== "general" ? `#/settings/${route.tab}` : "#/settings";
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
