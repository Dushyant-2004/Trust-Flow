import type { MilestoneStatus } from "@/lib/sample-data";

const styles: Record<MilestoneStatus, string> = {
  Completed: "border-emerald-300/15 bg-emerald-300/[0.08] text-emerald-200",
  "In progress": "border-blue-300/15 bg-blue-300/[0.08] text-blue-200",
  "Awaiting approval":
    "border-amber-300/15 bg-amber-300/[0.08] text-amber-100",
  Upcoming: "border-white/10 bg-white/[0.04] text-slate-400",
};

export function StatusBadge({ status }: { status: MilestoneStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium ${styles[status]}`}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}
