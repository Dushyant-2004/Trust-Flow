import { NextResponse } from "next/server";
import { destroySession } from "@/lib/server/session";

const NO_STORE = { "cache-control": "no-store" } as const;

/** Deletes the session record and clears the cookie. */
export async function POST() {
  try {
    await destroySession();
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Sign-out is temporarily unavailable." },
      { status: 503, headers: NO_STORE },
    );
  }
}
