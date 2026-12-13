import type {
  FreelanceRateType,
  FreelancerProfile,
} from "@/lib/freelancer-profile";

/**
 * Pure helpers for the public directory: query-parameter validation and link
 * building. Server pages and tests share them, so nothing from the URL reaches
 * Mongo unnormalized or unescaped. Type-only imports keep this module loadable
 * by `node --experimental-strip-types`.
 */

export const DIRECTORY_PAGE_SIZE = 12;
export const DIRECTORY_MAX_SEARCH = 60;
export const DIRECTORY_MAX_SKILL = 30;
const MAX_RATE = 1_000_000;
const MAX_PAGE = 10_000;

/** Public profile fields plus the server-confirmed verification flag. */
export type DirectoryFreelancer = Omit<FreelancerProfile, "updatedAt"> & {
  walletVerified: boolean;
};

export type DirectoryQueryParams = {
  q: string;
  skill: string;
  rateType?: FreelanceRateType;
  rateMax?: number;
  page: number;
};

export type RawDirectoryParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/** Strips control characters, collapses whitespace and caps the length. */
function cleanText(value: string | undefined, maxLength: number) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/**
 * Normalizes every filter accepted by the directory. Unknown or malformed
 * values are dropped rather than rejected, so a bad shared link still renders
 * the unfiltered list instead of an error page.
 */
export function parseDirectoryParams(raw: RawDirectoryParams): DirectoryQueryParams {
  const rateTypeRaw = cleanText(firstValue(raw.rateType), 10);
  const rateRaw = cleanText(firstValue(raw.rateMax), 20);
  const pageRaw = cleanText(firstValue(raw.page), 5);

  const rateNumber = Number(rateRaw);
  const pageNumber = Number.parseInt(pageRaw, 10);

  return {
    q: cleanText(firstValue(raw.q), DIRECTORY_MAX_SEARCH),
    skill: cleanText(firstValue(raw.skill), DIRECTORY_MAX_SKILL),
    rateType:
      rateTypeRaw === "hourly" || rateTypeRaw === "project"
        ? rateTypeRaw
        : undefined,
    rateMax:
      /^\d+(\.\d+)?$/.test(rateRaw) &&
      Number.isFinite(rateNumber) &&
      rateNumber > 0 &&
      rateNumber <= MAX_RATE
        ? Math.round(rateNumber * 100) / 100
        : undefined,
    page:
      /^\d{1,5}$/.test(pageRaw) && pageNumber > 0 && pageNumber <= MAX_PAGE
        ? pageNumber
        : 1,
  };
}

/** Escapes a user string before it is used inside a Mongo regex. */
export function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Keeps the current filters while moving to another page. */
export function directoryHref(
  params: DirectoryQueryParams,
  page = params.page,
) {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.skill) search.set("skill", params.skill);
  if (params.rateType) search.set("rateType", params.rateType);
  if (params.rateMax !== undefined) search.set("rateMax", String(params.rateMax));
  if (page > 1) search.set("page", String(page));
  const query = search.toString();
  return query
    ? `/dashboard/freelancers?${query}`
    : "/dashboard/freelancers";
}

/** Directory detail route for one public profile. */
export function freelancerProfileHref(username: string) {
  return `/dashboard/freelancers/${encodeURIComponent(username)}`;
}

/** Invitation form for one public profile. */
export function freelancerInviteHref(username: string) {
  return `${freelancerProfileHref(username)}/invite`;
}

/** `$45/hr` or `$900 per project`, matching the freelancer profile page. */
export function formatDirectoryRate(
  rateType: FreelanceRateType,
  rateAmount: number,
) {
  const amount = rateAmount.toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });
  return rateType === "hourly" ? `$${amount}/hr` : `$${amount} per project`;
}
