import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/server/api-guard";
import { isRateLimited, readJsonBody } from "@/lib/server/http";
import { linkEscrow } from "@/lib/server/messaging";

const NO_STORE = { "cache-control": "no-store" } as const;
const MAX_BODY_BYTES = 2 * 1024;

type Context = { params: Promise<{ id: string }> };

/**
 * Called by the client once the escrow transaction is confirmed. Participants
 * are re-read from the chain before the link is stored.
 */
export async function POST(request: Request, { params }: Context) {
  const guard = await requireApiSession("client");
  if (guard.error) return guard.error;

  if (await isRateLimited("chat:escrow", guard.session.email, 20, 600)) {
    return NextResponse.json(
      { error: "Too many escrow link attempts. Try again later." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "600" } },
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

  const record =
    typeof body.value === "object" && body.value !== null
      ? (body.value as { escrowId?: unknown; txHash?: unknown })
      : {};
  if (typeof record.escrowId !== "string" || typeof record.txHash !== "string") {
    return NextResponse.json(
      { error: "The escrow reference is incomplete." },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const result = await linkEscrow({
      email: guard.session.email,
      id,
      escrowId: record.escrowId,
      txHash: record.txHash,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: NO_STORE },
      );
    }
    return NextResponse.json({ deal: result.deal }, { status: 200, headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "The escrow could not be linked yet. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
