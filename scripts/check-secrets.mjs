// Blocks commits that include .env files or things that look like secret keys. Used by the Kiro hook and CI.
//   node scripts/check-secrets.mjs            -> scans staged changes
//   node scripts/check-secrets.mjs --all      -> scans every tracked file
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
const all = process.argv.includes("--all");
const files = execSync(all ? "git ls-files" : "git diff --cached --name-only --diff-filter=ACM", { encoding: "utf8" }).split("\n").filter(Boolean);
const bad = [];
const patterns = [
  [/-----BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY-----/, "private key"], [/AKIA[0-9A-Z]{16}/, "AWS access key"], [/AIza[0-9A-Za-z_-]{35}/, "Google API key (public web keys belong in env, not code)"],
  [/\b[a-f0-9]{128}\b/, "128-hex string (looks like a sha512 hash or key)"], [/"private_key"\s*:\s*"-----BEGIN/, "service account JSON"],
  [/^\s*(?:export\s+)?(REMITA_API_KEY|RESEND_API_KEY|BREVO_API_KEY|SESSION_SECRET|CRON_SHARED_SECRET)=[^\s#"']{8,}/m, "secret assigned a value"],
];
for (const f of files) {
  if (/(^|\/)\.env($|\.(?!example))/.test(f) && !f.endsWith(".example")) { bad.push(`${f}: .env files must never be committed`); continue; }
  if (/\.(jpg|png|webp|glb|lock|woff2?|js\.map)$|package-lock\.json$|vendor\/|lgas\.ts$|check-secrets\.mjs$|\.test\.ts$|seed-blur\.ts$/.test(f)) continue;
  let text; try { text = readFileSync(f, "utf8"); } catch { continue; }
  for (const [re, label] of patterns) if (re.test(text)) bad.push(`${f}: ${label}`);
}
if (bad.length) { console.error("Possible secrets found:\n  " + bad.join("\n  ")); process.exit(2); }
console.log(`secret scan ok (${files.length} files)`);
