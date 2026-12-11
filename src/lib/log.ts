/**
 * Privacy-safe logger. Bill contents must never reach logs, so this only
 * accepts an event name plus an allowlist of non-sensitive fields
 * (ids, counts, durations, status codes). Anything else is dropped.
 */
const ALLOWED_KEYS = new Set([
  "caseId",
  "letterId",
  "userId",
  "count",
  "ms",
  "status",
  "mime",
  "bytes",
  "letterType",
  "flagCount",
  "mode",
  "errorCode",
]);

type Safe = string | number | boolean | null | undefined;

export function redact(fields: Record<string, unknown>): Record<string, Safe> {
  const out: Record<string, Safe> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (!ALLOWED_KEYS.has(k)) continue;
    if (typeof v === "number" || typeof v === "boolean" || v === null || v === undefined) out[k] = v;
    else if (typeof v === "string" && v.length <= 64 && /^[\w.\-/:]+$/.test(v)) out[k] = v;
  }
  return out;
}

export const log = {
  info(event: string, fields: Record<string, unknown> = {}) {
    console.log(JSON.stringify({ level: "info", event, ...redact(fields) }));
  },
  error(event: string, err?: unknown, fields: Record<string, unknown> = {}) {
    // Only the error class/code is logged, never the message: API errors can echo request content.
    const errorCode =
      err && typeof err === "object" && "status" in err ? String((err as { status: unknown }).status) : err instanceof Error ? err.name : "unknown";
    console.error(JSON.stringify({ level: "error", event, ...redact({ ...fields, errorCode }) }));
  },
};
