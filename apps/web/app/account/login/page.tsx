import { AuthForm } from "../AuthForm";
import { AUTH_MODE } from "@/lib/auth";
export const metadata = { title: "Log in", robots: { index: false } };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; err?: string }> }) {
  const { next, err } = await searchParams;
  return <AuthForm mode="login" next={next && next.startsWith("/") && !next.startsWith("//") ? next : "/account"} firebase={AUTH_MODE === "firebase"} err={err} />;
}
