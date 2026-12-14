import { NextResponse } from "next/server";
import { validateDealTerms } from "@/lib/messaging";
import { requireApiSession } from "@/lib/server/api-guard";
import { isRateLimited, readJsonBody } from "@/lib/server/http";
import { proposeDeal } from "@/lib/server/messaging";

const NO_STORE = { "cache-control": "no-store" } as const;
const MAX_BODY_BYTES = 64 * 1024;

type Context = { params: Promise<{ id: string }> };

/**
 * Proposes or counters a deal. Every call appends a new version and clears
 * confirmations, so a previous agreement cannot survive a terms change.
 */
export async function POST(request: Request, { params }: Context) {
  const guard = await requireApiSession();
  if (guard.error) return guard.error;

  if (await isRateLimited("chat:deal", guard.session.email, 30, 600)) {
    return NextResponse.json(
      { error: "Too many deal updates. Try again in a few minutes." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "300" } },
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

  const validated = validateDealTerms(body.value);
  if (!validated.ok) {
    return NextResponse.json(
      { error: "Check the highlighted fields.", errors: validated.errors },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const result = await proposeDeal({
      email: guard.session.email,
      id,
      terms: validated.value,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: NO_STORE },
      );
    }
    return NextResponse.json({ deal: result.deal }, { status: 201, headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "The proposal could not be saved. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
