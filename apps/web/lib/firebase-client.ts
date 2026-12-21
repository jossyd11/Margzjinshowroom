"use client";
import { initializeApp, getApps } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";

export const firebaseEnabled = () => !!process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

export function firebaseApp() {
  if (getApps().length) return getApps()[0]!;
  const app = initializeApp({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
    databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
  });
  const key = process.env.NEXT_PUBLIC_APPCHECK_RECAPTCHA_SITE_KEY;
  if (key) {
    import("firebase/app-check")
      .then(({ initializeAppCheck, ReCaptchaV3Provider }) =>
        initializeAppCheck(app, { provider: new ReCaptchaV3Provider(key), isTokenAutoRefreshEnabled: true }))
      .catch(() => undefined);
  }
  return app;
}

export function firebaseAuth() {
  const a = getAuth(firebaseApp());
  if (process.env.NEXT_PUBLIC_AUTH_EMULATOR_URL && !(a as any)._mzEmu) {
    connectAuthEmulator(a, process.env.NEXT_PUBLIC_AUTH_EMULATOR_URL, { disableWarnings: true });
    (a as any)._mzEmu = true;
  }
  return a;
}
