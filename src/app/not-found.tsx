import Link from "next/link";

/** 404 for unknown routes and any `notFound()` call. */
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center gap-5 px-6 py-16">
      <p className="eyebrow">404</p>
      <h1 className="text-3xl font-semibold text-white">This page does not exist</h1>
      <p className="text-sm leading-6 text-slate-400">
        The link may be out of date, or the escrow ID it pointed at was never
        created. Check the URL, then open the dashboard to find your escrows.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          className="rounded-xl bg-indigo-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-indigo-300"
          href="/dashboard"
        >
          Open dashboard
        </Link>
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
