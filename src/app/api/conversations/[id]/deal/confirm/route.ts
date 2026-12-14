import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/server/api-guard";
import { confirmDeal } from "@/lib/server/messaging";

const NO_STORE = { "cache-control": "no-store" } as const;

type Context = { params: Promise<{ id: string }> };

/** Confirms the current proposal version for the signed-in participant. */
export async function POST(_request: Request, { params }: Context) {
  const guard = await requireApiSession();
  if (guard.error) return guard.error;

  const { id } = await params;
  try {
    const result = await confirmDeal({ email: guard.session.email, id });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: NO_STORE },
      );
    }
    return NextResponse.json(
      { deal: result.deal, agreed: result.agreed },
      { status: 200, headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "The agreement could not be confirmed. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
