import Link from "next/link";
import { Search, SlidersHorizontal, Users } from "lucide-react";
import { FreelancerCard } from "@/components/directory/freelancer-card";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import {
  directoryHref,
  parseDirectoryParams,
  type DirectoryQueryParams,
} from "@/lib/freelancer-directory";
import { requireVerifiedSession } from "@/lib/server/dashboard-gate";
import { listFreelancerDirectory } from "@/lib/server/freelancer-profiles";

export const metadata = {
  title: "Find freelancers",
};

// The page reads the session cookie and queries Mongo, so it cannot prerender.
export const instant = false;

export default async function FreelancersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireVerifiedSession("client");
  const params = parseDirectoryParams(await searchParams);
  const { items, total, page, pageSize } =
    await listFreelancerDirectory(params);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const hasFilters = Boolean(
    params.q || params.skill || params.rateType || params.rateMax,
  );

  return (
    <DashboardShell
      description="Browse freelancer profiles and find the right match for your next milestone"
      title="Freelancers"
    >
      <div className="space-y-5">
        <FilterForm params={params} />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-tf-muted" role="status">
            {total === 0
              ? "No freelancers found"
              : `${total} freelancer${total === 1 ? "" : "s"}`}
            {hasFilters && " matching your filters"}
          </p>
          {hasFilters && (
            <Link
              className="text-sm font-medium text-tf-accent-soft transition hover:text-tf-ink"
              href="/dashboard/freelancers"
            >
              Clear filters
            </Link>
          )}
        </div>

        {items.length === 0 ? (
          <div className="surface-card rounded-2xl p-8 text-center">
            <Users aria-hidden="true" className="mx-auto size-8 text-tf-muted" />
            <p className="mt-3 text-base font-semibold text-tf-ink">
              {hasFilters
                ? "No freelancers match these filters"
                : "No freelancer profiles yet"}
            </p>
            <p className="mx-auto mt-1 max-w-[46ch] text-sm leading-6 text-tf-muted">
              {hasFilters
                ? "Try a broader search, a different skill, or a higher rate."
                : "Profiles appear here as freelancers finish onboarding."}
            </p>
            {hasFilters && (
              <Link
                className="mt-4 inline-flex h-10 items-center rounded-xl border border-tf-ink/15 px-4 text-sm font-medium text-tf-ink transition hover:border-tf-ink/40"
                href="/dashboard/freelancers"
              >
                Show all freelancers
              </Link>
            )}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((freelancer) => (
              <FreelancerCard
                freelancer={freelancer}
                key={freelancer.username}
              />
            ))}
          </div>
        )}

        {pageCount > 1 && (
          <nav
            aria-label="Directory pagination"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-tf-ink/10 pt-4"
          >
            {page > 1 ? (
              <Link
                className="inline-flex h-10 items-center rounded-xl border border-tf-ink/15 px-4 text-sm font-medium text-tf-ink transition hover:border-tf-ink/40"
                href={directoryHref(params, page - 1)}
              >
                Previous
              </Link>
            ) : (
              <span aria-hidden="true" />
            )}
            <p className="text-sm text-tf-muted">
              Page {Math.min(page, pageCount)} of {pageCount}
            </p>
            {page < pageCount ? (
              <Link
                className="inline-flex h-10 items-center rounded-xl border border-tf-ink/15 px-4 text-sm font-medium text-tf-ink transition hover:border-tf-ink/40"
                href={directoryHref(params, page + 1)}
              >
                Next
              </Link>
            ) : (
              <span aria-hidden="true" />
            )}
          </nav>
        )}
      </div>
    </DashboardShell>
  );
}

function FilterForm({ params }: { params: DirectoryQueryParams }) {
  return (
    <form
      action="/dashboard/freelancers"
      className="surface-card grid gap-4 rounded-2xl p-5 sm:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr_1fr_auto]"
      role="search"
    >
      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-tf-muted">
          Search
        </span>
        <span className="relative block">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tf-muted"
          />
          <input
            className="h-10 w-full rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] pl-9 pr-3 text-sm text-tf-ink placeholder:text-tf-muted focus:border-tf-accent focus:outline-none"
            defaultValue={params.q}
            maxLength={60}
            name="q"
            placeholder="Name or title"
            type="search"
          />
        </span>
      </label>

      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-tf-muted">
          Skill
        </span>
        <input
          className="h-10 w-full rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] px-3 text-sm text-tf-ink placeholder:text-tf-muted focus:border-tf-accent focus:outline-none"
          defaultValue={params.skill}
          maxLength={30}
          name="skill"
          placeholder="e.g. Solidity"
          type="text"
        />
      </label>

      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-tf-muted">
          Rate type
        </span>
        <select
          className="h-10 w-full rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] px-3 text-sm text-tf-ink focus:border-tf-accent focus:outline-none"
          defaultValue={params.rateType ?? ""}
          name="rateType"
        >
          <option value="">Any type</option>
          <option value="hourly">Per hour</option>
          <option value="project">Per project</option>
        </select>
      </label>

      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-tf-muted">
          Max rate (USD)
        </span>
        <input
          className="h-10 w-full rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] px-3 text-sm text-tf-ink placeholder:text-tf-muted focus:border-tf-accent focus:outline-none"
          defaultValue={params.rateMax ?? ""}
          inputMode="decimal"
          min={0}
          name="rateMax"
          placeholder="No limit"
          step="0.01"
          type="number"
        />
      </label>

      <button
        className="inline-flex h-10 items-center justify-center gap-2 self-end rounded-xl bg-tf-accent px-5 text-sm font-bold text-white transition hover:bg-tf-accent-soft"
        type="submit"
      >
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        Filter
      </button>
    </form>
  );
}
