import { Info } from "lucide-react";

export function PreviewBanner() {
  return (
    <div
      className="flex items-start gap-3 rounded-xl border border-amber-300/15 bg-amber-300/[0.06] px-4 py-3"
      role="note"
    >
      <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-200" />
      <p className="text-sm leading-6 text-amber-100">
        Preview environment. All projects, balances, and activity are sample
        data; no funds are deposited, locked, or paid.
      </p>
    </div>
  );
}
