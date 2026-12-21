"use client";
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const isDev = process.env.NODE_ENV === "development";
  return (
    <div className="py-16 text-center">
      <h1 className="font-display text-3xl">Something went wrong</h1>
      <p className="mt-2 text-muted">Please try again. If it keeps happening, contact support.</p>
      {isDev && (
        <details className="mx-auto mt-4 max-w-2xl rounded border border-line bg-white p-4 text-left text-xs">
          <summary className="cursor-pointer font-semibold">Error detail (dev only)</summary>
          <pre className="mt-2 overflow-auto text-accent">{error?.message}{"\n"}{error?.stack}</pre>
        </details>
      )}
      <button className="btn mt-6" onClick={reset}>Try again</button>
    </div>
  );
}
