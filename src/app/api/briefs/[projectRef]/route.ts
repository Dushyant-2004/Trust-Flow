import { NextResponse } from "next/server";
import {
  getMetadataProjectRef,
  parseEscrowMetadata,
} from "@/lib/escrow-metadata";
import { getBriefCollection } from "@/lib/server/briefs";

const PROJECT_REF_PATTERN = /^0x[0-9a-f]{64}$/;
// ponytail: flat body cap instead of per-field limits; raise only if real briefs
// hit it. Verified content is content-addressed, so an oversized doc is the only
// abuse this endpoint really allows.
const MAX_BODY_BYTES = 32 * 1024;

type Context = { params: Promise<{ projectRef: string }> };

function readProjectRef(projectRef: string) {
  const normalized = projectRef.toLowerCase();
  return PROJECT_REF_PATTERN.test(normalized) ? normalized : undefined;
}

export async function GET(_request: Request, { params }: Context) {
  const projectRef = readProjectRef((await params).projectRef);
  if (!projectRef) {
    return NextResponse.json({ error: "Invalid project reference." }, { status: 400 });
  }

  try {
    const brief = await (await getBriefCollection()).findOne({ _id: projectRef });
    if (!brief) {
      return NextResponse.json({ error: "Brief not found." }, { status: 404 });
    }
    return NextResponse.json({ metadata: brief.metadata });
  } catch {
    return NextResponse.json(
      { error: "The brief store is unreachable. The link still works on its own." },
      { status: 503 },
    );
  }
}

export async function POST(request: Request, { params }: Context) {
  const projectRef = readProjectRef((await params).projectRef);
  if (!projectRef) {
    return NextResponse.json({ error: "Invalid project reference." }, { status: 400 });
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "This brief is too large to store." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "The request body is not valid JSON." }, { status: 400 });
  }

  const metadata = parseEscrowMetadata(
    typeof body === "object" && body !== null
      ? (body as { metadata?: unknown }).metadata
      : undefined,
  );
  if (!metadata) {
    return NextResponse.json({ error: "The brief is incomplete or malformed." }, { status: 400 });
  }

  // No auth needed: the brief must hash to its own key, so nobody can plant a
  // brief that does not match the on-chain projectRef.
  if (getMetadataProjectRef(metadata) !== projectRef) {
    return NextResponse.json(
      { error: "The brief does not match this project reference." },
      { status: 422 },
    );
  }

  try {
    const result = await (await getBriefCollection()).updateOne(
      { _id: projectRef },
      { $set: { metadata, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
      { upsert: true },
    );
    return NextResponse.json({ stored: true }, { status: result.upsertedCount ? 201 : 200 });
  } catch {
    return NextResponse.json(
      { error: "The brief could not be stored. It is still kept in this browser." },
      { status: 503 },
    );
  }
}
