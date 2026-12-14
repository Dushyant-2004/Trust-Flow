import { NextResponse } from "next/server";
import { isChatRequestAction } from "@/lib/messaging";
import { requireApiSession } from "@/lib/server/api-guard";
import { isRateLimited, readJsonBody } from "@/lib/server/http";
import { respondToRequest } from "@/lib/server/messaging";

const NO_STORE = { "cache-control": "no-store" } as const;
const MAX_BODY_BYTES = 2 * 1024;

type Context = { params: Promise<{ id: string }> };

/** The invited freelancer accepts (creating the conversation) or rejects. */
export async function PATCH(request: Request, { params }: Context) {
  const guard = await requireApiSession("freelancer");
  if (guard.error) return guard.error;

  if (await isRateLimited("chat:respond", guard.session.email, 60, 60)) {
    return NextResponse.json(
      { error: "Too many updates. Wait a minute and try again." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "60" } },
    );
  }

  const { id } = await params;
  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (!body.ok) {
    return NextResponse.json(
      { error: body.error },
      { status: body.status, headers: NO_STORE },
    );
  }

  const action =
    typeof body.value === "object" &&
    body.value !== null &&
    "action" in body.value
      ? (body.value as { action?: unknown }).action
      : undefined;
  if (!isChatRequestAction(action)) {
    return NextResponse.json(
      { error: "Choose accept or reject." },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const result = await respondToRequest({
      id,
      email: guard.session.email,
      action,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: NO_STORE },
      );
    }
    return NextResponse.json(
      { conversationId: result.conversationId },
      { status: 200, headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "The request could not be updated. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
