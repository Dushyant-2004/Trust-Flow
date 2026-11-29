"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock3,
  FileCheck2,
  FolderKanban,
  Search,
  ShieldCheck,
  WalletCards,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { previewActivity, previewProjects } from "@/lib/sample-data";
import { StatusBadge } from "@/components/ui/status-badge";

const metrics = [
  {
    label: "Total funds in escrow",
    value: "$17,200",
    helper: "3 active sample projects",
    icon: WalletCards,
    tone: "text-blue-200 bg-blue-400/10",
  },
  {
    label: "Active projects",
    value: "3",
    helper: "Across 3 clients",
    icon: FolderKanban,
    tone: "text-violet-200 bg-violet-400/10",
  },
  {
    label: "Completed projects",
    value: "1",
    helper: "In this sample workspace",
    icon: Check,
    tone: "text-emerald-200 bg-emerald-400/10",
  },
  {
    label: "Pending approvals",
    value: "1",
    helper: "Sample milestone review",
    icon: Clock3,
    tone: "text-amber-100 bg-amber-300/10",
  },
];

const activityIcons = {
  review: Clock3,
  complete: Check,
  created: FileCheck2,
};

const currency = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

export function DashboardOverview() {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");

  const filteredProjects = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return previewProjects.filter((project) => {
      const matchesQuery =
        normalizedQuery.length === 0 ||
        [project.title, project.client, project.freelancer].some((value) =>
          value.toLowerCase().includes(normalizedQuery),
        );
      const matchesStatus =
        statusFilter === "All statuses" || project.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [query, statusFilter]);

  const clearFilters = () => {
    setQuery("");
    setStatusFilter("All statuses");
  };

  return (
    <div className="space-y-8">
      <section aria-label="Sample workspace summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ label, value, helper, icon: Icon, tone }) => (
          <div className="surface-card rounded-2xl p-4 sm:p-5" key={label}>
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-medium text-slate-300">{label}</p>
              <span className={`flex size-9 items-center justify-center rounded-xl ${tone}`}>
                <Icon aria-hidden="true" className="size-[17px]" />
              </span>
            </div>
            <p className="mt-4 text-3xl font-semibold tracking-tight text-white">
              {value}
              {label === "Total funds in escrow" && (
                <span className="ml-1.5 text-sm font-medium text-slate-400">
                  USDC
                </span>
              )}
            </p>
            <p className="mt-1 text-xs text-slate-400">{helper}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(290px,0.8fr)]">
        <section className="min-w-0" id="projects">
          <div className="mb-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-xl font-semibold text-white">Escrow projects</h2>
              <p className="mt-1 text-sm text-slate-400">
                Browse the sample projects in this preview workspace.
              </p>
            </div>
            <Link
              className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-lg bg-indigo-400 px-4 text-sm font-semibold text-slate-950 transition hover:bg-indigo-300 sm:self-auto"
              href="/create-escrow"
            >
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
              Create escrow
            </Link>
          </div>

          <div className="mb-4 flex flex-col gap-2 sm:flex-row">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Search escrow projects</span>
              <Search
                aria-hidden="true"
                className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"
              />
              <input
                className="h-10 w-full rounded-xl border border-white/[0.09] bg-white/[0.025] pl-9 pr-9 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-indigo-300/40 focus:ring-2 focus:ring-indigo-400/10"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search projects or people..."
                type="search"
                value={query}
              />
              {query && (
                <button
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
                  onClick={() => setQuery("")}
                  type="button"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              )}
            </label>
            <label className="sm:w-44">
              <span className="sr-only">Filter projects by status</span>
              <select
                className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#151e36] px-3 text-sm text-slate-200 outline-none focus:border-indigo-300/40 focus:ring-2 focus:ring-indigo-400/10"
                onChange={(event) => setStatusFilter(event.target.value)}
                value={statusFilter}
              >
                <option>All statuses</option>
                <option>In progress</option>
                <option>Awaiting approval</option>
                <option>Completed</option>
              </select>
            </label>
          </div>

          <div aria-live="polite" className="mb-3 text-xs text-slate-400">
            Showing {filteredProjects.length} of {previewProjects.length} sample
            projects
          </div>

          <div className="grid gap-3">
            <AnimatePresence mode="popLayout">
              {filteredProjects.map((project) => (
                <motion.article
                  animate={{ opacity: 1, y: 0 }}
                  className="surface-card rounded-2xl"
                  exit={{ opacity: 0, y: 8 }}
                  initial={{ opacity: 0, y: 8 }}
                  key={project.id}
                  layout
                  transition={{ duration: 0.2 }}
                >
                  <Link
                    className="block rounded-2xl p-4 outline-none transition hover:bg-white/[0.025] focus-visible:ring-2 focus-visible:ring-indigo-300/50 sm:p-5"
                    href={`/escrow/${project.id}`}
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-400/15 to-violet-400/15 text-xs font-semibold text-indigo-100">
                          {project.freelancerInitials}
                        </span>
                        <div className="min-w-0">
                          <h3 className="truncate text-base font-semibold text-white">
                            {project.title}
                          </h3>
                          <p className="mt-1 truncate text-sm text-slate-300">
                            {project.client}
                            <span className="px-1.5 text-slate-600">with</span>
                            {project.freelancer}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-4 sm:justify-end">
                        <StatusBadge status={project.status} />
                        <span className="text-sm font-semibold text-white">
                          ${currency.format(project.amount)}
                          <span className="ml-1 text-xs font-medium text-slate-400">
                            {project.token}
                          </span>
                        </span>
                      </div>
                    </div>
                    <div className="mt-5 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
                      <div>
                        <div className="mb-2 flex justify-between text-xs text-slate-400">
                          <span>Milestone progress</span>
                          <span>{project.progress}%</span>
                        </div>
                        <div
                          aria-label={`Sample milestone progress ${project.progress}%`}
                          className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]"
                          role="img"
                        >
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-blue-400 to-violet-400"
                            style={{ width: `${project.progress}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-xs text-slate-400 sm:pl-5 sm:text-right">
                        {project.updatedAt}
                      </span>
                    </div>
                  </Link>
                </motion.article>
              ))}
            </AnimatePresence>

            {filteredProjects.length === 0 && (
              <div className="surface-subtle rounded-2xl px-6 py-12 text-center">
                <span className="mx-auto flex size-11 items-center justify-center rounded-xl bg-white/[0.04] text-slate-400">
                  <Search aria-hidden="true" className="size-5" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-white">
                  No preview projects found
                </h3>
                <p className="mt-2 text-sm text-slate-300">
                  Try another search or clear the current filters.
                </p>
                <button
                  className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-indigo-200 hover:text-white"
                  onClick={clearFilters}
                  type="button"
                >
                  <X aria-hidden="true" className="size-3.5" />
                  Clear filters
                </button>
              </div>
            )}
          </div>
        </section>

        <aside className="min-w-0">
          <div className="mb-4">
            <h2 className="text-xl font-semibold text-white">Recent activity</h2>
            <p className="mt-1 text-sm text-slate-400">
              Illustrative events from the sample workspace.
            </p>
          </div>
          <div className="surface-card rounded-2xl p-4 sm:p-5">
            <ol className="space-y-5">
              {previewActivity.map((activity, index) => {
                const Icon = activityIcons[activity.kind];
                return (
                  <li className="relative flex gap-3" key={`${activity.title}-${activity.time}`}>
                    {index < previewActivity.length - 1 && (
                      <span
                        aria-hidden="true"
                        className="absolute left-[15px] top-8 h-[calc(100%+0.25rem)] w-px bg-white/[0.07]"
                      />
                    )}
                    <span className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-[#1a2541] text-indigo-200">
                      <Icon aria-hidden="true" className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <Link
                        className="text-sm font-medium leading-6 text-slate-100 transition hover:text-indigo-200"
                        href={`/escrow/${activity.projectId}`}
                      >
                        {activity.title}
                      </Link>
                      <p className="mt-0.5 truncate text-xs text-slate-400">
                        {activity.detail}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {activity.time}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
            <div className="mt-5 border-t border-white/[0.07] pt-4">
              <p className="flex items-center gap-2 text-xs text-slate-400">
                <ArrowDownLeft aria-hidden="true" className="size-3.5" />
                Sample activity only; no on-chain events are queried.
              </p>
            </div>
          </div>
          <div className="mt-4 rounded-2xl border border-indigo-300/10 bg-indigo-400/[0.04] p-4">
            <div className="flex items-center gap-2 text-indigo-200">
              <ShieldCheck aria-hidden="true" className="size-4" />
              <h3 className="text-sm font-semibold">A note on this preview</h3>
            </div>
            <p className="mt-2 text-sm leading-6 text-slate-300">
              Values and statuses are illustrative UI data. They do not
              represent actual balances or payments.
            </p>
            <Link
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-indigo-200 hover:text-white"
              href="/create-escrow"
            >
              Try the form preview <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
