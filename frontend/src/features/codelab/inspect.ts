/** How console.log shows a value, close to what Node and the browser print. */
export function inspect(value: unknown, depth = 0, seen: Set<object> = new Set()): string {
  if (typeof value === "string") return depth ? JSON.stringify(value) : value;
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (typeof value === "function") return `[Function: ${value.name || "(anonymous)"}]`;
  if (typeof value === "bigint") return `${value}n`;
  if (typeof value === "symbol") return value.toString();
  if (typeof value !== "object") return String(value);
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  if (value instanceof Date) return value.toISOString();
  if (seen.has(value)) return "[Circular]";
  if (depth > 3) return Array.isArray(value) ? "[Array]" : "[Object]";
  seen.add(value);
  const inner = (v: unknown) => inspect(v, depth + 1, seen);
  let out: string;
  if (Array.isArray(value)) out = value.length ? `[ ${value.map(inner).join(", ")} ]` : "[]";
  else if (value instanceof Map) out = `Map(${value.size}) { ${[...value].map(([k, v]) => `${inner(k)} => ${inner(v)}`).join(", ")} }`;
  else if (value instanceof Set) out = `Set(${value.size}) { ${[...value].map(inner).join(", ")} }`;
  else {
    const entries = Object.entries(value).map(([k, v]) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${inner(v)}`);
    out = entries.length ? `{ ${entries.join(", ")} }` : "{}";
  }
  seen.delete(value);
  return out;
}
