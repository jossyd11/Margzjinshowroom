// Grants the Firebase custom claim admin:true to ADMIN_BOOTSTRAP_EMAIL. Run ONCE per project after that person has signed up.
//   GOOGLE_APPLICATION_CREDENTIALS=... FIREBASE_PROJECT_ID=margzjin-staging ADMIN_BOOTSTRAP_EMAIL=you@domain.com node scripts/grant-admin.mjs
// (or with FIREBASE_AUTH_EMULATOR_HOST set for the emulator). Refuses to run if an admin already exists unless --force.
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
const email = process.env.ADMIN_BOOTSTRAP_EMAIL;
if (!email) { console.error("Set ADMIN_BOOTSTRAP_EMAIL"); process.exit(1); }
initializeApp(process.env.FIREBASE_PROJECT_ID ? { projectId: process.env.FIREBASE_PROJECT_ID } : undefined);
const auth = getAuth();
const existing = [];
for (let page = await auth.listUsers(1000); ; page = await auth.listUsers(1000, page.pageToken)) {
  existing.push(...page.users.filter((u) => u.customClaims?.admin === true).map((u) => u.email));
  if (!page.pageToken) break;
}
if (existing.length && !process.argv.includes("--force")) { console.error(`An admin already exists (${existing.join(", ")}). Use --force to add another.`); process.exit(2); }
const user = await auth.getUserByEmail(email);
await auth.setCustomUserClaims(user.uid, { ...(user.customClaims ?? {}), admin: true });
console.log(`admin:true granted to ${email}. They must sign out and in again.`);
