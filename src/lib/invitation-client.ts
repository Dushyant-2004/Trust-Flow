import type {
  InvitationAction,
  InvitationErrors,
  InvitationInput,
} from "@/lib/invitation";

type ApiBody = {
  error?: unknown;
  errors?: unknown;
  invitation?: unknown;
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

function readErrors(value: unknown): InvitationErrors | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const errors: InvitationErrors = {};
  for (const [field, message] of Object.entries(value)) {
    if (typeof message === "string" && message) errors[field] = message;
  }
  return Object.keys(errors).length > 0 ? errors : undefined;
}

function readInvitationId(value: unknown) {
  if (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string"
  ) {
    return value.id;
  }
  return undefined;
}

export type SendInvitationResult =
  | { ok: true; id: string }
  | { ok: false; message: string; errors?: InvitationErrors };

/** Sends a validated invitation as the signed-in client. */
export async function sendInvitation(
  input: InvitationInput,
): Promise<SendInvitationResult> {
  const response = await fetch("/api/invitations", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
    cache: "no-store",
  });
  const body = await readJson(response);
  const id = readInvitationId(body.invitation);

  if (response.ok && id) return { ok: true, id };

  return {
    ok: false,
    message: apiError(body, "The invitation could not be sent. Try again."),
    errors: readErrors(body.errors),
  };
}

export type UpdateInvitationResult = { ok: true } | { ok: false; message: string };

/** Accept, reject or cancel one invitation as the signed-in participant. */
export async function updateInvitation(
  id: string,
  action: InvitationAction,
): Promise<UpdateInvitationResult> {
  const response = await fetch(`/api/invitations/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action }),
    cache: "no-store",
  });
  const body = await readJson(response);

  if (response.ok) return { ok: true };

  return {
    ok: false,
    message: apiError(body, "The invitation could not be updated. Try again."),
  };
}
