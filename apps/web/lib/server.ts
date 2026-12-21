import { getStore, getProviders, AppError, reportError } from "@margzjin/core";
import { NextResponse } from "next/server";
export { getStore, getProviders };

export const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** Uniform JSON error handling for route handlers. Internal errors are never leaked. */
export function fail(e: unknown) {
  if (e instanceof AppError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
  void reportError(e, { layer: "api" });
  return NextResponse.json({ error: "Something went wrong. Please try again.", code: "internal" }, { status: 500 });
}
export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
