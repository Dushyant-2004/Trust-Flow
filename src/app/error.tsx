"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * Route-level error boundary. Keeps a failed render on-brand instead of showing
 * the browser's default error screen, and never exposes the raw stack trace.
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center gap-5 px-6 py-16">
      <p className="eyebrow">Something went wrong</p>
      <h1 className="text-3xl font-semibold text-white">This page could not load</h1>
      <p className="text-sm leading-6 text-slate-400">
        The page hit an unexpected error before it finished rendering. Nothing was
        sent to the chain, so no escrow state changed. Reload the page or head back
        home to try again.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          className="rounded-xl bg-indigo-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-indigo-300"
          onClick={reset}
          type="button"
        >
          Try again
        </button>
        <Link
          className="rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-white/30"
          href="/"
        >
          Back to home
        </Link>
      </div>
    </main>
  );
}
