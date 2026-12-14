import { NextResponse } from "next/server";
import { validateMessageBody } from "@/lib/messaging";
import { requireApiSession } from "@/lib/server/api-guard";
import { isRateLimited, readJsonBody } from "@/lib/server/http";
import { listMessages, sendMessage } from "@/lib/server/messaging";

const NO_STORE = { "cache-control": "no-store" } as const;
const MAX_BODY_BYTES = 16 * 1024;

type Context = { params: Promise<{ id: string }> };

/** Polled by the open thread: new messages, the current deal and read state. */
export async function GET(request: Request, { params }: Context) {
  const guard = await requireApiSession();
  if (guard.error) return guard.error;

  const { id } = await params;
  const url = new URL(request.url);
  const after = url.searchParams.get("after") ?? undefined;
  const before = url.searchParams.get("before") ?? undefined;

  try {
    const result = await listMessages({
      email: guard.session.email,
      id,
      after,
      before,
      limit: 100,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: NO_STORE },
      );
    }
    return NextResponse.json(
      {
        messages: result.messages,
        deal: result.deal,
        role: result.role,
        hasMore: result.hasMore,
      },
      { status: 200, headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "Messages could not be loaded. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}

/** Sends one message as the signed-in participant. */
export async function POST(request: Request, { params }: Context) {
  const guard = await requireApiSession();
  if (guard.error) return guard.error;

  if (await isRateLimited("chat:message", guard.session.email, 40, 60)) {
    return NextResponse.json(
      { error: "You are sending messages too quickly. Wait a moment." },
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

  const text = validateMessageBody(body.value);
  if (!text) {
    return NextResponse.json(
      { error: "Write a message between 1 and 4,000 characters." },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const result = await sendMessage({
      email: guard.session.email,
      id,
      body: text,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: NO_STORE },
      );
    }
    return NextResponse.json(
      { message: result.message },
      { status: 201, headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "The message could not be sent. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
