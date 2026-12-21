/** Remove secrets and gateway hashes from anything that is logged or sent to an error tracker. */
export function redact(text: string): string {
  let out = String(text);
  for (const k of ["REMITA_API_KEY", "REMITA_API_TOKEN", "RESEND_API_KEY", "BREVO_API_KEY", "SESSION_SECRET", "CRON_SHARED_SECRET", "TURNSTILE_SECRET_KEY", "SENTRY_AUTH_TOKEN"]) {
    const v = process.env[k]; if (v && v.length >= 6) out = out.split(v).join("[redacted]");
  }
  return out
    .replace(/\b[a-f0-9]{128}\b/gi, "[hash]")               // sha512 hex
    .replace(/(remitaConsumerToken=)[^,\s"']+/gi, "$1[redacted]")
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/g, "$1[redacted]")
    .replace(/(api[-_]?key["'=:\s]+)[A-Za-z0-9._-]{8,}/gi, "$1[redacted]");
}

/**
 * Minimal Sentry reporter over the HTTP store API (no SDK). Set SENTRY_DSN. Best effort, never throws.
 * For stack-trace source maps and browser errors, add the full @sentry/nextjs SDK later.
 */
export async function reportError(err: unknown, ctx: Record<string, string> = {}, fetchImpl: typeof fetch = fetch): Promise<void> {
  const message = redact(err instanceof Error ? `${err.name}: ${err.message}\n${err.stack ?? ""}` : String(err));
  console.error("[error]", message.split("\n")[0]);
  const dsn = process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN; if (!dsn) return;
  try {
    const u = new URL(dsn); const project = u.pathname.replace("/", "");
    await fetchImpl(`${u.protocol}//${u.host}/api/${project}/store/?sentry_key=${u.username}&sentry_version=7`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: message.slice(0, 4000), level: "error", platform: "node", timestamp: Date.now() / 1000, environment: process.env.NEXT_PUBLIC_APP_ENV ?? "development", tags: ctx }),
    });
  } catch { /* swallow */ }
}
