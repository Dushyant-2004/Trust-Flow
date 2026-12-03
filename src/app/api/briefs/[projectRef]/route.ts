import { NextResponse } from "next/server";
import {
  getMetadataProjectRef,
  parseEscrowMetadata,
} from "@/lib/escrow-metadata";
import {
  clientIp,
  hasJsonContentType,
  isRateLimited,
  readTextLimited,
} from "@/lib/server/http";
import { getBriefCollection } from "@/lib/server/briefs";

const PROJECT_REF_PATTERN = /^0x[0-9a-f]{64}$/;
// ponytail: flat body cap instead of per-field limits; raise only if real briefs
// hit it. Verified content is content-addressed, so an oversized doc is the only
// abuse this endpoint really allows.
const MAX_BODY_BYTES = 32 * 1024;

type Context = { params: Promise<{ projectRef: string }> };

const NO_STORE = { "cache-control": "no-store" } as const;
// A brief is immutable once stored: its URL *is* its hash.
const IMMUTABLE = { "cache-control": "public, max-age=31536000, immutable" } as const;

function readProjectRef(projectRef: string) {
  const normalized = projectRef.toLowerCase();
  return PROJECT_REF_PATTERN.test(normalized) ? normalized : undefined;
}

function tooManyRequests() {
  return NextResponse.json(
    { error: "Too many requests. Wait a minute and try again." },
    { status: 429, headers: { ...NO_STORE, "retry-after": "60" } },
  );
}

export async function GET(request: Request, { params }: Context) {
  const projectRef = readProjectRef((await params).projectRef);
  if (!projectRef) {
    return NextResponse.json(
      { error: "Invalid project reference." },
      { status: 400, headers: NO_STORE },
    );
  }

  if (await isRateLimited("briefs:get", clientIp(request), 120, 60)) {
    return tooManyRequests();
  }

  try {
    const brief = await (await getBriefCollection()).findOne({ _id: projectRef });
    if (!brief) {
      return NextResponse.json(
        { error: "Brief not found." },
        { status: 404, headers: NO_STORE },
      );
    }
    return NextResponse.json({ metadata: brief.metadata }, { headers: IMMUTABLE });
  } catch {
    return NextResponse.json(
      { error: "The brief store is unreachable. The link still works on its own." },
      { status: 503, headers: NO_STORE },
    );
  }
}

export async function POST(request: Request, { params }: Context) {
  const projectRef = readProjectRef((await params).projectRef);
  if (!projectRef) {
    return NextResponse.json(
      { error: "Invalid project reference." },
      { status: 400, headers: NO_STORE },
    );
  }

  if (!hasJsonContentType(request)) {
    return NextResponse.json(
      { error: "Send this request as application/json." },
      { status: 415, headers: NO_STORE },
    );
  }

  if (await isRateLimited("briefs:post", clientIp(request), 20, 60)) {
    return tooManyRequests();
  }

  const body = await readTextLimited(request, MAX_BODY_BYTES);
  if (!body.ok) {
    return NextResponse.json(
      {
        error:
          body.reason === "too_large"
            ? "This brief is too large to store."
            : "The request body could not be read.",
      },
      { status: body.reason === "too_large" ? 413 : 400, headers: NO_STORE },
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body.text);
  } catch {
    return NextResponse.json(
      { error: "The request body is not valid JSON." },
      { status: 400, headers: NO_STORE },
    );
  }

  const metadata = parseEscrowMetadata(
    typeof parsed === "object" && parsed !== null
      ? (parsed as { metadata?: unknown }).metadata
      : undefined,
  );
  if (!metadata) {
    return NextResponse.json(
      { error: "The brief is incomplete or malformed." },
      { status: 400, headers: NO_STORE },
    );
  }

  // No auth needed: the brief must hash to its own key, so nobody can plant a
  // brief that does not match the on-chain projectRef.
  if (getMetadataProjectRef(metadata) !== projectRef) {
    return NextResponse.json(
      { error: "The brief does not match this project reference." },
      { status: 422, headers: NO_STORE },
    );
  }

  try {
    const result = await (await getBriefCollection()).updateOne(
      { _id: projectRef },
      { $set: { metadata, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
      { upsert: true },
    );
    return NextResponse.json(
      { stored: true },
      { status: result.upsertedCount ? 201 : 200, headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "The brief could not be stored. It is still kept in this browser." },
      { status: 503, headers: NO_STORE },
    );
  }
}
