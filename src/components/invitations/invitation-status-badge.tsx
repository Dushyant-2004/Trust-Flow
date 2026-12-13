import {
  INVITATION_STATUS_LABELS,
  type InvitationStatus,
} from "@/lib/invitation";
import { cn } from "@/lib/utils";

const statusTones: Record<InvitationStatus, string> = {
  pending: "border-amber-300/25 bg-amber-300/10 text-amber-200",
  accepted: "border-emerald-300/25 bg-emerald-300/10 text-emerald-200",
  rejected: "border-rose-300/25 bg-rose-300/10 text-rose-200",
  cancelled: "border-tf-ink/15 bg-tf-ink/[0.06] text-tf-muted",
};

export function InvitationStatusBadge({
  status,
  className,
}: {
  status: InvitationStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em]",
        statusTones[status],
        className,
      )}
    >
      {INVITATION_STATUS_LABELS[status]}
    </span>
  );
}
