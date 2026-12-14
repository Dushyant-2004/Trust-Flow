import { NextResponse } from "next/server";
import { validateChatRequestInput } from "@/lib/messaging";
import { requireApiSession } from "@/lib/server/api-guard";
import { isRateLimited, readJsonBody } from "@/lib/server/http";
import { createChatRequest } from "@/lib/server/messaging";

const NO_STORE = { "cache-control": "no-store" } as const;
const MAX_BODY_BYTES = 16 * 1024;

/** Clients open a private chat request with one freelancer profile. */
export async function POST(request: Request) {
  const guard = await requireApiSession("client");
  if (guard.error) return guard.error;

  if (await isRateLimited("chat:request", guard.session.email, 20, 3600)) {
    return NextResponse.json(
      { error: "Too many chat requests sent. Try again later." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "3600" } },
    );
  }

  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (!body.ok) {
    return NextResponse.json(
      { error: body.error },
      { status: body.status, headers: NO_STORE },
    );
  }

  const validated = validateChatRequestInput(body.value);
  if (!validated.ok) {
    return NextResponse.json(
      { error: "Check the highlighted fields.", errors: validated.errors },
      { status: 400, headers: NO_STORE },
    );
  }

  const username =
    typeof body.value === "object" &&
    body.value !== null &&
    "freelancerUsername" in body.value &&
    typeof (body.value as { freelancerUsername?: unknown }).freelancerUsername ===
      "string"
      ? (body.value as { freelancerUsername: string }).freelancerUsername.trim()
      : "";
  if (!username) {
    return NextResponse.json(
      { error: "Choose a freelancer to contact." },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const result = await createChatRequest({
      clientEmail: guard.session.email,
      clientWallet: guard.session.wallet,
      freelancerUsername: username,
      ...validated.value,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: NO_STORE },
      );
    }
    return NextResponse.json(
      { request: result.request },
      { status: 201, headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "The chat request could not be sent. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
