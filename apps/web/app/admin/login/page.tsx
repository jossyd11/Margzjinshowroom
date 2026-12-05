import { login } from "../actions";
import { Notice } from "../Notice";
export default async function Login({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const { err } = await searchParams;
  const dev = process.env.NODE_ENV !== "production" && !process.env.ADMIN_PASSWORD;
  return (
    <form action={login} className="mx-auto max-w-sm space-y-4 border border-line bg-white p-6">
      <h1 className="font-display text-2xl">Admin sign in</h1><Notice err={err} />
      <div><label className="label" htmlFor="password">Password</label><input id="password" name="password" type="password" required autoComplete="current-password" className="input" /></div>
      <button className="btn w-full">Sign in</button>
      {dev && <p className="text-xs text-muted">Dev default password: <code>margzjin-admin</code>. Set ADMIN_PASSWORD to change it.</p>}
    </form>
  );
}
