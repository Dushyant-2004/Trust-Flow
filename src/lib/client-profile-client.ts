import type {
  ClientProfile,
  ClientProfileErrors,
  ClientProfileInput,
} from "@/lib/client-profile";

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

function readErrors(value: unknown): ClientProfileErrors | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const errors: ClientProfileErrors = {};
  for (const [field, message] of Object.entries(value)) {
    if (typeof message === "string" && message) errors[field] = message;
  }
  return Object.keys(errors).length > 0 ? errors : undefined;
}

function isProfile(value: unknown): value is ClientProfile {
  return (
    typeof value === "object" &&
    value !== null &&
    "username" in value &&
    typeof value.username === "string"
  );
}

export async function fetchClientProfile(): Promise<ClientProfile | null> {
  const response = await fetch("/api/client/profile", { cache: "no-store" });
  const body = await readJson(response);
  if (!response.ok) {
    throw new Error(apiError(body, "The profile could not be loaded."));
  }
  return isProfile(body.profile) ? body.profile : null;
}

export type SaveClientProfileResult =
  | { ok: true; profile: ClientProfile }
  | { ok: false; message: string; errors?: ClientProfileErrors };

/** Creates or updates the signed-in client's profile. */
export async function saveClientProfile(
  input: ClientProfileInput,
): Promise<SaveClientProfileResult> {
  const response = await fetch("/api/client/profile", {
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
