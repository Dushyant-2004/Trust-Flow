import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleDollarSign,
  Clock3,
  FileCheck2,
  UserRound,
} from "lucide-react";
import type { EscrowProject } from "@/lib/sample-data";
import { StatusBadge } from "@/components/ui/status-badge";

type EscrowDetailProps = {
  project: EscrowProject;
};

const currency = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

const activity = [
  {
    title: "Project preview created",
    detail: "Sample agreement details added to the workspace.",
    time: "Nov 16, 2026 · 10:42 AM",
    icon: FileCheck2,
  },
  {
    title: "Milestone marked complete",
    detail: "Illustrative status update from the preview data.",
    time: "Nov 21, 2026 · 3:18 PM",
    icon: Check,
  },
  {
    title: "Latest project update",
    detail: "Progress shown here is sample UI content only.",
    time: "Today · 9:15 AM",
    icon: Clock3,
  },
];

export function EscrowDetail({ project }: EscrowDetailProps) {
  const completedMilestones = project.milestones.filter(
    (milestone) => milestone.status === "Completed",
  ).length;

  return (
    <div className="space-y-6">
      <Link
        className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 transition hover:text-white"
        href="/dashboard"
      >
        <ArrowLeft aria-hidden="true" className="size-3.5" />
        Back to dashboard
      </Link>

      <section className="surface-card overflow-hidden rounded-2xl">
        <div className="border-b border-white/[0.07] p-5 sm:p-7">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-start">
            <div className="min-w-0">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <StatusBadge status={project.status} />
                <span className="rounded-full border border-white/[0.08] px-2.5 py-1 text-[10px] text-slate-400">
                  Sample project
                </span>
              </div>
              <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                {project.title}
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Created Nov 16, 2026
                <span className="px-2 text-slate-600">·</span>
                Last updated {project.updatedAt.replace("Updated ", "")}
              </p>
            </div>
            <Link
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 text-xs font-medium text-slate-200 transition hover:bg-white/[0.07]"
              href="/create-escrow"
            >
              Create a preview
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          </div>
        </div>

        <div className="grid divide-y divide-white/[0.07] md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="p-5 sm:p-6">
            <p className="text-[11px] font-medium text-slate-500">
              PROJECT VALUE <span className="text-indigo-200">(SAMPLE)</span>
            </p>
            <p className="mt-2 text-2xl font-semibold text-white">
              ${currency.format(project.amount)}
              <span className="ml-1.5 text-xs font-medium text-slate-400">
                {project.token}
              </span>
            </p>
            <p className="mt-1 text-[10px] text-slate-500">
              Illustrative amount only; no funds are held.
            </p>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-[11px] font-medium text-slate-500">
              MILESTONE PROGRESS
            </p>
            <p className="mt-2 text-2xl font-semibold text-white">
              {completedMilestones}
              <span className="text-slate-500">
                {" "}
                / {project.milestones.length}
              </span>
            </p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-400 to-violet-400"
                style={{ width: `${project.progress}%` }}
              />
            </div>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-[11px] font-medium text-slate-500">
              PAYMENT STATUS <span className="text-indigo-200">(PREVIEW)</span>
            </p>
            <div className="mt-3">
              <StatusBadge status={project.status} />
            </div>
            <p className="mt-2 text-[10px] text-slate-500">
              UI status only. No payment action has occurred.
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.75fr)]">
        <section>
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-white">Milestones</h2>
              <p className="mt-1 text-xs text-slate-500">
                Scope and status shown from temporary sample data.
              </p>
            </div>
            <span className="text-[10px] text-slate-500">
              {project.milestones.length} milestones
            </span>
          </div>
          <div className="grid gap-3">
            {project.milestones.map((milestone, index) => (
              <article
                className="surface-card rounded-2xl p-4 sm:p-5"
                key={`${milestone.title}-${index}`}
              >
                <div className="flex gap-3">
                  <div className="flex shrink-0 flex-col items-center">
                    <span
                      className={`flex size-8 items-center justify-center rounded-full text-xs font-semibold ${
                        milestone.status === "Completed"
                          ? "bg-emerald-300/10 text-emerald-200"
                          : milestone.status === "In progress"
                            ? "bg-blue-300/10 text-blue-200 ring-1 ring-blue-300/20"
                            : "bg-white/[0.05] text-slate-400"
                      }`}
                    >
                      {milestone.status === "Completed" ? (
                        <Check aria-hidden="true" className="size-4" />
                      ) : (
                        String(index + 1).padStart(2, "0")
                      )}
                    </span>
                    {index < project.milestones.length - 1 && (
                      <span
                        aria-hidden="true"
                        className="mt-2 h-6 w-px bg-white/[0.07]"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 pb-1">
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-100">
                          {milestone.title}
                        </h3>
                        <p className="mt-1 text-xs leading-5 text-slate-400">
                          {milestone.description}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                        <span className="text-xs font-semibold text-white">
                          ${currency.format(milestone.amount)} {project.token}
                        </span>
                        <StatusBadge status={milestone.status} />
                      </div>
                    </div>
                    <p className="mt-3 text-[10px] text-slate-500">
                      Due {milestone.dueDate}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <aside className="space-y-6">
          <section>
            <h2 className="mb-4 text-lg font-semibold text-white">
              Project participants
            </h2>
            <div className="surface-card divide-y divide-white/[0.07] rounded-2xl">
              <div className="flex items-center gap-3 p-4">
                <span className="flex size-10 items-center justify-center rounded-xl bg-blue-400/10 text-blue-200">
                  <UserRound aria-hidden="true" className="size-[18px]" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                    Client
                  </p>
                  <p className="mt-1 truncate text-sm font-medium text-white">
                    {project.client}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-400/10 text-xs font-semibold text-violet-100">
                  {project.freelancerInitials}
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                    Freelancer
                  </p>
                  <p className="mt-1 truncate text-sm font-medium text-white">
                    {project.freelancer}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {project.freelancerRole}
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">
                Activity history
              </h2>
              <span className="text-[10px] text-slate-500">Sample</span>
            </div>
            <div className="surface-card rounded-2xl p-4 sm:p-5">
              <ol className="space-y-5">
                {activity.map(({ title, detail, time, icon: Icon }, index) => (
                  <li className="relative flex gap-3" key={title}>
                    {index < activity.length - 1 && (
                      <span
                        aria-hidden="true"
                        className="absolute left-[15px] top-8 h-[calc(100%+0.25rem)] w-px bg-white/[0.07]"
                      />
                    )}
                    <span className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-[#1a2541] text-indigo-200">
                      <Icon aria-hidden="true" className="size-3.5" />
                    </span>
                    <div className="pt-0.5">
                      <p className="text-xs font-medium text-slate-200">{title}</p>
                      <p className="mt-1 text-[10px] leading-5 text-slate-500">
                        {detail}
                      </p>
                      <p className="mt-1 text-[10px] text-slate-600">{time}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
            <div className="flex items-center gap-2 text-slate-300">
              <CircleDollarSign aria-hidden="true" className="size-4 text-indigo-200" />
              <p className="text-xs font-medium">Payment activity is disabled</p>
            </div>
            <p className="mt-2 text-[11px] leading-5 text-slate-500">
              This page is a visual preview. Approval and release actions are
              not available.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
