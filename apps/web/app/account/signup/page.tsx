import { AuthForm } from "../AuthForm";
import { AUTH_MODE } from "@/lib/auth";
export const metadata = { title: "Create account", robots: { index: false } };
export default async function Signup({ searchParams }: { searchParams: Promise<{ next?: string; err?: string }> }) {
  const { next, err } = await searchParams;
  return <AuthForm mode="signup" next={next && next.startsWith("/") && !next.startsWith("//") ? next : "/account"} firebase={AUTH_MODE === "firebase"} err={err} />;
}
