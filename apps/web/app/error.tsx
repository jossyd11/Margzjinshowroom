"use client";
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return <div className="py-16 text-center"><h1 className="font-display text-3xl">Something went wrong</h1><p className="mt-2 text-muted">Please try again. If it keeps happening, contact support.</p><button className="btn mt-6" onClick={reset}>Try again</button></div>;
}
