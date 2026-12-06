"use client";
import { useEffect, useState } from "react";
import { isInAppBrowser, isMobileBrowser } from "@margzjin/shared";
import Link from "next/link";
import { login, signup } from "./actions";

/** Local mode: plain server-action form. Firebase mode: Firebase SDK sign-in (email/password or Google), then a server session. */
export function AuthForm({ mode, next, firebase, err }: { mode: "login" | "signup"; next: string; firebase: boolean; err?: string }) {
  const [msg, setMsg] = useState<string | undefined>(err);
  const [busy, setBusy] = useState(false);
  const [inApp, setInApp] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setInApp(isInAppBrowser(navigator.userAgent));
    if (!firebase) return;
    // Returning from Google after a full-page redirect (used on phones): finish the sign-in.
    (async () => {
      try {
        const { firebaseAuth } = await import("@/lib/firebase-client"); const A = await import("firebase/auth");
        const res = await A.getRedirectResult(firebaseAuth());
        if (res?.user) { setBusy(true); await fbFinish(await res.user.getIdToken(true)); }
      } catch (er) { setMsg(friendly((er as Error).message)); setBusy(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebase]);

  async function fbFinish(idToken: string) {
    const r = await fetch("/api/auth/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Sign-in failed");
    window.location.href = j.admin && next === "/account" ? "/admin" : next;
  }
  async function fbSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMsg(undefined);
    const f = new FormData(e.currentTarget); const email = String(f.get("email")), password = String(f.get("password"));
    try {
      const { firebaseAuth } = await import("@/lib/firebase-client");
      const A = await import("firebase/auth"); const auth = firebaseAuth();
      const cred = mode === "signup" ? await A.createUserWithEmailAndPassword(auth, email, password) : await A.signInWithEmailAndPassword(auth, email, password);
      if (mode === "signup") { await A.updateProfile(cred.user, { displayName: String(f.get("name") ?? "") }); await A.sendEmailVerification(cred.user).catch(() => undefined); }
      await fbFinish(await cred.user.getIdToken(true));
    } catch (er) { setMsg(friendly((er as Error).message)); setBusy(false); }
  }
  async function google() {
    setBusy(true); setMsg(undefined);
    try {
      const { firebaseAuth } = await import("@/lib/firebase-client"); const A = await import("firebase/auth");
      const auth = firebaseAuth(); const provider = new A.GoogleAuthProvider(); provider.setCustomParameters({ prompt: "select_account" });
      if (isMobileBrowser(navigator.userAgent)) { await A.signInWithRedirect(auth, provider); return; }   // popups are unreliable on phones
      const cred = await A.signInWithPopup(auth, provider); await fbFinish(await cred.user.getIdToken(true));
    } catch (er) { setMsg(friendly((er as Error).message)); setBusy(false); }
  }
  const fields = (
    <>
      {mode === "signup" && <div><label className="label" htmlFor="name">Full name</label><input id="name" name="name" required minLength={2} autoComplete="name" className="input" /></div>}
      <div><label className="label" htmlFor="email">Email</label><input id="email" name="email" type="email" required autoComplete="email" className="input" /></div>
      <div><label className="label" htmlFor="password">Password</label><input id="password" name="password" type="password" required minLength={mode === "signup" ? 8 : 1} autoComplete={mode === "signup" ? "new-password" : "current-password"} className="input" />{mode === "signup" && <p className="mt-1 text-xs text-muted">At least 8 characters.</p>}</div>
    </>
  );
  return (
    <div className="mx-auto max-w-sm space-y-4 border border-line bg-white p-6">
      <h1 className="font-display text-2xl">{mode === "login" ? "Log in" : "Create your account"}</h1>
      {msg && <p role="alert" className="border border-accent p-3 text-sm text-accent">{msg}</p>}
      {firebase ? (
        <form onSubmit={fbSubmit} className="space-y-3">{fields}<button className="btn w-full" disabled={busy}>{mode === "login" ? "Log in" : "Sign up"}</button>
          {inApp ? (
            <div role="note" className="space-y-2 border border-line bg-paper p-3 text-sm">
              <p className="font-semibold">Google sign-in doesn't work inside this app</p>
              <p className="text-muted">Open this page in Chrome or Safari (use the ⋯ or share menu, then "Open in browser"), or sign in with email above.</p>
              <button type="button" className="underline" onClick={async () => { try { await navigator.clipboard.writeText(window.location.href); setCopied(true); } catch { /* ignore */ } }}>{copied ? "Link copied" : "Copy link"}</button>
            </div>
          ) : (
            <button type="button" className="btn btn-outline w-full" onClick={google} disabled={busy}>Continue with Google</button>
          )}</form>
      ) : (
        <form action={mode === "login" ? login : signup} className="space-y-3"><input type="hidden" name="next" value={next} />{fields}<button className="btn w-full">{mode === "login" ? "Log in" : "Sign up"}</button></form>
      )}
      <p className="text-sm text-muted">{mode === "login" ? <>New here? <Link className="underline" href={`/account/signup?next=${encodeURIComponent(next)}`}>Create an account</Link></> : <>Have an account? <Link className="underline" href={`/account/login?next=${encodeURIComponent(next)}`}>Log in</Link></>}</p>
    </div>
  );
}
function friendly(m: string) {
  if (/email-already-in-use/.test(m)) return "An account with this email already exists. Log in instead.";
  if (/invalid-credential|wrong-password|user-not-found/.test(m)) return "Wrong email or password";
  if (/weak-password/.test(m)) return "Use at least 8 characters";
  if (/popup-closed|cancelled-popup/.test(m)) return "Sign-in was cancelled";
  if (/disallowed_useragent|operation-not-supported/.test(m)) return "Google sign-in is not available in this browser. Open the page in Chrome or Safari, or use email.";
  if (/unauthorized-domain/.test(m)) return "This site's domain is not authorized for sign-in yet.";
  return "Could not sign you in. Please try again.";
}
