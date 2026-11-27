/**
 * Links between the three SASTRA web apps (chat app, admin portal, landing page).
 *
 * Each link is a full URL from VITE_<APP>_URL if set (e.g. a production domain),
 * otherwise this page's own host on VITE_<APP>_PORT — so links keep working from
 * another device on the LAN. Defaults are the `npm run dev` ports; Docker passes
 * its ports in at build time (see docker-compose.yml).
 */
const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

function siblingUrl(url: string | undefined, port: string | undefined, devPort: string): string {
  if (url) return url.replace(/\/+$/, "");
  const p = port || devPort;
  if (typeof window === "undefined" || !window.location?.hostname) return `http://localhost:${p}`;
  return `${window.location.protocol}//${window.location.hostname}:${p}`;
}

export const CHAT_APP_URL = siblingUrl(env.VITE_CHAT_APP_URL, env.VITE_CHAT_APP_PORT, "5173");
export const CHAT_LOGIN_URL = `${CHAT_APP_URL}/?auth=login`;
export const ADMIN_URL = siblingUrl(env.VITE_ADMIN_URL, env.VITE_ADMIN_PORT, "5174");
export const PUBLIC_SITE_URL = siblingUrl(env.VITE_PUBLIC_SITE_URL, env.VITE_PUBLIC_SITE_PORT, "5175");
