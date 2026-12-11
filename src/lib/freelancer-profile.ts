/**
 * Validation for freelancer profiles. Shared by the form (for instant
 * feedback) and the API route (which is the only place the result is trusted).
 * Keep this module free of server-only imports so the browser can use it too.
 */

export const USERNAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{2,23}$/;
export const MAX_SKILLS = 12;
export const MAX_SKILL_LENGTH = 30;
export const MAX_BIO_LENGTH = 500;
export const MAX_URL_LENGTH = 300;
/** ~120 KB decoded; the browser downscales photos to 192px first. */
export const MAX_AVATAR_CHARS = 160_000;

export type FreelanceRateType = "hourly" | "project";

export const RATE_TYPES: readonly FreelanceRateType[] = ["hourly", "project"];

export type FreelancerProfileInput = {
  username: string;
  avatarUrl: string;
  title: string;
  skills: string[];
  bio: string;
  rateType: FreelanceRateType;
  rateAmount: number;
  portfolioUrl: string;
  githubUrl: string;
};

export type FreelancerProfile = FreelancerProfileInput & {
  /** ISO timestamp, display only. */
  updatedAt: string;
};

export type ProfileErrors = Record<string, string>;

export type ProfileValidation =
  | { ok: true; value: FreelancerProfileInput }
  | { ok: false; errors: ProfileErrors };

const AVATAR_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function normalizeUrl(
  value: unknown,
  field: "portfolio" | "github",
): { ok: true; value: string } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: true, value: "" };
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
  if (field === "github" && !/(^|\.)github\.com$/i.test(url.hostname)) {
    return { ok: false, error: "Use a github.com link." };
  }

  return { ok: true, value: url.toString() };
}

function normalizeSkills(
  value: unknown,
): { ok: true; value: string[] } | { ok: false; error: string } {
  if (value === undefined || value === null) {
    return { ok: false, error: "Add at least one skill." };
  }
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    return { ok: false, error: "Skills must be a list of short labels." };
  }

  const seen = new Set<string>();
  const skills: string[] = [];
  for (const raw of value as string[]) {
    const skill = raw.trim().replace(/\s+/g, " ");
    if (!skill) continue;
    if (skill.length > MAX_SKILL_LENGTH) {
      return { ok: false, error: `Keep each skill under ${MAX_SKILL_LENGTH} characters.` };
    }
    const key = skill.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    skills.push(skill);
  }

  if (skills.length === 0) return { ok: false, error: "Add at least one skill." };
  if (skills.length > MAX_SKILLS) {
    return { ok: false, error: `Add up to ${MAX_SKILLS} skills.` };
  }
  return { ok: true, value: skills };
}

/**
 * Validates and normalizes one profile payload. Unknown fields (including a
 * wallet or email) are ignored: the API route takes both from the session.
 */
export function validateFreelancerProfile(input: unknown): ProfileValidation {
  const raw = asRecord(input);
  const errors: ProfileErrors = {};

  const username = typeof raw.username === "string" ? raw.username.trim() : "";
  if (!USERNAME_PATTERN.test(username)) {
    errors.username =
      "Use 3–24 letters, numbers or underscores, starting with a letter.";
  }

  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  if (title.length < 2 || title.length > 80) {
    errors.title = "Add a professional title between 2 and 80 characters.";
  }

  const rawBio = typeof raw.bio === "string" ? raw.bio.trim() : "";
  if (rawBio.length < 10 || rawBio.length > MAX_BIO_LENGTH) {
    errors.bio = `Write a short bio between 10 and ${MAX_BIO_LENGTH} characters.`;
  }

  const skills = normalizeSkills(raw.skills);
  if (!skills.ok) errors.skills = skills.error;

  const rateType = raw.rateType;
  if (rateType !== "hourly" && rateType !== "project") {
    errors.rateType = "Choose hourly or per project.";
  }

  const rateNumber =
    typeof raw.rateAmount === "number"
      ? raw.rateAmount
      : typeof raw.rateAmount === "string"
        ? Number(raw.rateAmount)
        : Number.NaN;
  if (!Number.isFinite(rateNumber) || rateNumber <= 0 || rateNumber > 1_000_000) {
    errors.rateAmount = "Enter a rate between 0 and 1,000,000.";
  }

  const portfolio = normalizeUrl(raw.portfolioUrl, "portfolio");
  if (!portfolio.ok) errors.portfolioUrl = portfolio.error;

  const github = normalizeUrl(raw.githubUrl, "github");
  if (!github.ok) errors.githubUrl = github.error;

  let avatarUrl = "";
  if (raw.avatarUrl !== undefined && raw.avatarUrl !== null && raw.avatarUrl !== "") {
    if (
      typeof raw.avatarUrl !== "string" ||
      raw.avatarUrl.length > MAX_AVATAR_CHARS ||
      !AVATAR_PATTERN.test(raw.avatarUrl)
    ) {
      errors.avatarUrl = "Upload a PNG, JPEG or WebP photo under 120 KB.";
    } else {
      avatarUrl = raw.avatarUrl;
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      username,
      avatarUrl,
      title,
      skills: skills.ok ? skills.value : [],
      bio: rawBio,
      rateType: rateType === "project" ? "project" : "hourly",
      rateAmount: Math.round(rateNumber * 100) / 100,
      portfolioUrl: portfolio.ok ? portfolio.value : "",
      githubUrl: github.ok ? github.value : "",
    },
  };
}
