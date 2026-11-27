/**
 * A message someone can act on, from a failed sign-in / sign-up request
 * (RTK Query error shapes: { status: "FETCH_ERROR" } when the server can't be
 * reached, { status: 400, data: { detail } } when it answered with an error).
 */
export function authErrorMessage(err: unknown, lang: string, fallback: string): string {
  const e = err as { status?: unknown; data?: { detail?: unknown } } | undefined;
  if (e?.status === "FETCH_ERROR" || e?.status === "TIMEOUT_ERROR") {
    return lang === "km"
      ? "មិនអាចភ្ជាប់ទៅម៉ាស៊ីនមេ Sastra AI បានទេ។ សូមពិនិត្យការតភ្ជាប់ ហើយព្យាយាមម្តងទៀត។"
      : "Can't reach the Sastra AI server. Check your connection and try again.";
  }
  const detail = e?.data?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  // FastAPI validation errors arrive as a list: show the first one's message.
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as { msg?: unknown };
    if (typeof first?.msg === "string") return first.msg;
  }
  return fallback;
}
