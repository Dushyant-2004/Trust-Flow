import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/server/api-guard";
import { isRateLimited } from "@/lib/server/http";
import {
  getFreelancerRequestInbox,
  markFreelancerRequestsSeen,
} from "@/lib/server/messaging";

const NO_STORE = { "cache-control": "no-store" } as const;

/** Polled by the freelancer workspace: unseen chat requests for the bell + popup. */
export async function GET() {
  const guard = await requireApiSession("freelancer");
  if (guard.error) return guard.error;

  if (await isRateLimited("chat:inbox", guard.session.email, 120, 60)) {
    return NextResponse.json(
      { error: "Too many refreshes. Try again shortly." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "60" } },
    );
  }

  try {
    const inbox = await getFreelancerRequestInbox(guard.session.email);
    return NextResponse.json(inbox, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Chat requests could not be loaded." },
      { status: 503, headers: NO_STORE },
    );
  }
}

/** The freelancer opened the requests page: clear the bell and the popup. */
export async function POST() {
  const guard = await requireApiSession("freelancer");
  if (guard.error) return guard.error;

  try {
    await markFreelancerRequestsSeen(guard.session.email);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Chat requests could not be marked as read." },
      { status: 503, headers: NO_STORE },
    );
  }
}
