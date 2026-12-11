import type {
  FreelancerProfile,
  FreelancerProfileInput,
  ProfileErrors,
} from "@/lib/freelancer-profile";

type ApiBody = {
  error?: unknown;
  errors?: unknown;
  profile?: unknown;
};

async function readJson(response: Response): Promise<ApiBody> {
  try {
    return (await response.json()) as ApiBody;
  } catch {
    return {};
  }
}

function apiError(body: ApiBody, fallback: string) {
  return typeof body.error === "string" && body.error ? body.error : fallback;
}

function readErrors(value: unknown): ProfileErrors | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const errors: ProfileErrors = {};
  for (const [field, message] of Object.entries(value)) {
    if (typeof message === "string" && message) errors[field] = message;
  }
  return Object.keys(errors).length > 0 ? errors : undefined;
}

function isProfile(value: unknown): value is FreelancerProfile {
  return (
    typeof value === "object" &&
    value !== null &&
    "username" in value &&
    typeof value.username === "string"
  );
}

export async function fetchFreelancerProfile(): Promise<FreelancerProfile | null> {
  const response = await fetch("/api/freelancer/profile", { cache: "no-store" });
  const body = await readJson(response);
  if (!response.ok) {
    throw new Error(apiError(body, "The profile could not be loaded."));
  }
  return isProfile(body.profile) ? body.profile : null;
}

export type SaveProfileResult =
  | { ok: true; profile: FreelancerProfile }
  | { ok: false; message: string; errors?: ProfileErrors };

/** Creates or updates the signed-in freelancer's profile. */
export async function saveFreelancerProfile(
  input: FreelancerProfileInput,
): Promise<SaveProfileResult> {
  const response = await fetch("/api/freelancer/profile", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
    cache: "no-store",
  });
  const body = await readJson(response);

  if (response.ok && isProfile(body.profile)) {
    return { ok: true, profile: body.profile };
  }

  return {
    ok: false,
    message: apiError(body, "The profile could not be saved. Try again."),
    errors: readErrors(body.errors),
  };
}
