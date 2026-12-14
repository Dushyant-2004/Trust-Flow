import type { ChatRequestStatus, DealStatus } from "@/lib/messaging";
import { cn } from "@/lib/utils";

const requestTones: Record<ChatRequestStatus, string> = {
  pending: "border-amber-300/25 bg-amber-300/10 text-amber-200",
  accepted: "border-emerald-300/25 bg-emerald-300/10 text-emerald-200",
  rejected: "border-rose-300/25 bg-rose-300/10 text-rose-200",
};

const requestLabels: Record<ChatRequestStatus, string> = {
  pending: "Pending",
  accepted: "Accepted",
  rejected: "Rejected",
};

const dealTones: Record<DealStatus, string> = {
  negotiating: "border-sky-300/25 bg-sky-300/10 text-sky-200",
  agreed: "border-emerald-300/25 bg-emerald-300/10 text-emerald-200",
  escrowed: "border-violet-300/25 bg-violet-300/10 text-violet-200",
};

const dealLabels: Record<DealStatus, string> = {
  negotiating: "Negotiating",
  agreed: "Agreement confirmed",
  escrowed: "Escrow created",
};

const base =
  "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em]";

export function ChatRequestStatusBadge({ status }: { status: ChatRequestStatus }) {
  return <span className={cn(base, requestTones[status])}>{requestLabels[status]}</span>;
}

export function DealStatusBadge({ status }: { status: DealStatus }) {
  return <span className={cn(base, dealTones[status])}>{dealLabels[status]}</span>;
}
