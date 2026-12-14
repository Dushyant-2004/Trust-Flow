/**
 * Validation for client profiles. Shared by the form (for instant feedback)
 * and the API route (which is the only place the result is trusted). Keep this
 * module free of server-only imports so the browser can use it too.
 */

import {
  MAX_AVATAR_CHARS,
  MAX_BIO_LENGTH,
  MAX_URL_LENGTH,
  USERNAME_PATTERN,
} from "./freelancer-profile.ts";

export const MAX_FULL_NAME_LENGTH = 80;
export const MAX_COMPANY_LENGTH = 80;
export const MAX_INDUSTRY_LENGTH = 60;
export const MAX_LOCATION_LENGTH = 80;

/** Fields every client profile must have. */
export type ClientProfileInput = {
  fullName: string;
  username: string;
  title: string;
  bio: string;
  /** `undefined` keeps the stored photo, `""` removes it. */
  avatarUrl?: string;
  company?: string;
  industry?: string;
  location?: string;
  websiteUrl?: string;
  linkedinUrl?: string;
};

/** A saved profile. Same shape, with every optional field resolved. */
export type ClientProfile = {
  fullName: string;
  username: string;
  title: string;
  bio: string;
  avatarUrl: string;
  company: string;
  industry: string;
  location: string;
  websiteUrl: string;
  linkedinUrl: string;
  updatedAt: string;
};

/** What a public profile page may render. No email, wallet or session data. */
export type PublicClientProfile = Omit<ClientProfile, "updatedAt">;

export type ClientProfileErrors = Record<string, string>;

export type ClientProfileValidation =
  | { ok: true; value: ClientProfileInput }
  | { ok: false; errors: ClientProfileErrors };

const AVATAR_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function requiredText(
  value: unknown,
  min: number,
  max: number,
  label: string,
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof value !== "string") {
    return { ok: false, error: `Enter your ${label}.` };
  }
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (trimmed.length < min || trimmed.length > max) {
    return {
      ok: false,
      error: `Use between ${min} and ${max} characters for the ${label}.`,
    };
  }
  return { ok: true, value: trimmed };
}

/** `undefined` means "leave as stored", so optional fields can be patched. */
function optionalText(
  value: unknown,
  max: number,
  label: string,
): { ok: true; value: string | undefined } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: true, value: undefined };
  if (typeof value !== "string") {
    return { ok: false, error: `Enter a valid ${label}.` };
  }
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (trimmed.length > max) {
    return { ok: false, error: `Keep the ${label} under ${max} characters.` };
  }
  return { ok: true, value: trimmed };
}

function optionalUrl(
  value: unknown,
  hostPattern?: RegExp,
): { ok: true; value: string | undefined } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: true, value: undefined };
  if (typeof value !== "string") {
    return { ok: false, error: "Enter a valid URL." };
  }
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: "" };
  if (trimmed.length > MAX_URL_LENGTH) {
    return { ok: false, error: `Keep the link under ${MAX_URL_LENGTH} characters.` };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, error: "Include https:// in the link." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, error: "Use an http or https link." };
  }
  if (hostPattern && !hostPattern.test(url.hostname)) {
    return { ok: false, error: "Use a linkedin.com link." };
  }
  return { ok: true, value: url.toString() };
}

/**
 * Validates one profile payload. Unknown fields (including an email or
 * username owner) are ignored: the API route takes identity from the session.
 */
export function validateClientProfile(input: unknown): ClientProfileValidation {
  const raw = asRecord(input);
  const errors: ClientProfileErrors = {};

  const fullName = requiredText(
    raw.fullName,
    2,
    MAX_FULL_NAME_LENGTH,
    "full name",
  );
  if (!fullName.ok) errors.fullName = fullName.error;

  const username = typeof raw.username === "string" ? raw.username.trim() : "";
  if (!USERNAME_PATTERN.test(username)) {
    errors.username =
      "Use 3–24 letters, numbers or underscores, starting with a letter.";
  }

  const title = requiredText(raw.title, 2, 80, "professional title");
  if (!title.ok) errors.title = title.error;

  const bio = typeof raw.bio === "string" ? raw.bio.trim() : "";
  if (bio.length < 10 || bio.length > MAX_BIO_LENGTH) {
    errors.bio = `Write an introduction between 10 and ${MAX_BIO_LENGTH} characters.`;
  }

  const company = optionalText(raw.company, MAX_COMPANY_LENGTH, "company name");
  if (!company.ok) errors.company = company.error;

  const industry = optionalText(raw.industry, MAX_INDUSTRY_LENGTH, "industry");
  if (!industry.ok) errors.industry = industry.error;

  const location = optionalText(raw.location, MAX_LOCATION_LENGTH, "location");
  if (!location.ok) errors.location = location.error;

  const websiteUrl = optionalUrl(raw.websiteUrl);
  if (!websiteUrl.ok) errors.websiteUrl = websiteUrl.error;

  const linkedinUrl = optionalUrl(raw.linkedinUrl, /(^|\.)linkedin\.com$/i);
  if (!linkedinUrl.ok) errors.linkedinUrl = linkedinUrl.error;

  let avatarUrl: string | undefined;
  if (raw.avatarUrl === undefined || raw.avatarUrl === null) {
    avatarUrl = undefined;
  } else if (raw.avatarUrl === "") {
    avatarUrl = "";
  } else if (
    typeof raw.avatarUrl !== "string" ||
    raw.avatarUrl.length > MAX_AVATAR_CHARS ||
    !AVATAR_PATTERN.test(raw.avatarUrl)
  ) {
    errors.avatarUrl = "Upload a PNG, JPEG or WebP photo under 120 KB.";
  } else {
    avatarUrl = raw.avatarUrl;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      fullName: fullName.ok ? fullName.value : "",
      username,
      title: title.ok ? title.value : "",
      bio,
      avatarUrl,
      company: company.ok ? company.value : undefined,
      industry: industry.ok ? industry.value : undefined,
      location: location.ok ? location.value : undefined,
      websiteUrl: websiteUrl.ok ? websiteUrl.value : undefined,
      linkedinUrl: linkedinUrl.ok ? linkedinUrl.value : undefined,
    },
  };
}

/** Case-insensitive public profile path used by chat and request links. */
export function clientProfileHref(username: string) {
  return `/clients/${encodeURIComponent(username)}`;
}
