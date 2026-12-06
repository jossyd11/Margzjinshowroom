// Kiro PreToolUse hook: before any `git commit`, scan staged files for .env files and secret-looking strings.
import { spawnSync } from "node:child_process";
let raw = ""; for await (const c of process.stdin) raw += c;
let cmd = ""; try { const j = JSON.parse(raw); cmd = String(j?.tool_input?.command ?? j?.toolInput?.command ?? ""); } catch { /* not JSON */ }
if (/\bgit\s+(-[^\s]+\s+)*commit\b/.test(cmd)) {
  const r = spawnSync("node", ["scripts/check-secrets.mjs"], { stdio: ["ignore", "inherit", "inherit"] });
  process.exit(r.status ?? 0);
}
process.exit(0);
