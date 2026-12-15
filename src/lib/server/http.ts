import { resolveClientIp } from "@/lib/server/client-ip";
import { getDb } from "@/lib/server/mongo";

const MAX_BODY_BYTES = 32 * 1024;

/**
 * Spoof-resistant client key for rate limiting, delegated to the centralized
 * resolver. Trusts no header unless `TRUSTFLOW_TRUSTED_PROXY_HOPS` says how
 * many proxies sanitize `X-Forwarded-For`; otherwise one shared bucket.
 */
export function clientIp(request: Request) {
  return resolveClientIp(request.headers.get("x-forwarded-for"));
}

/**
 * Reads a request body without trusting `Content-Length`. Stops reading as soon
 * as the cap is crossed, so an oversized upload cannot buffer in memory.
 */
export async function readTextLimited(
  request: Request,
  maxBytes = MAX_BODY_BYTES,
): Promise<{ ok: true; text: string } | { ok: false; reason: "too_large" | "unreadable" }> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { ok: false, reason: "too_large" };
  }

  if (!request.body) return { ok: true, text: "" };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { ok: false, reason: "too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: "unreadable" };
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(bytes) };
}

export function hasJsonContentType(request: Request) {
  return request.headers.get("content-type")?.toLowerCase().startsWith("application/json") ?? false;
}

export type JsonBody =
  | { ok: true; value: unknown }
  | { ok: false; status: number; error: string };

/** Size-limited JSON body reader shared by the auth routes. */
export async function readJsonBody(
  request: Request,
  maxBytes = MAX_BODY_BYTES,
): Promise<JsonBody> {
  if (!hasJsonContentType(request)) {
    return { ok: false, status: 415, error: "Send this request as application/json." };
  }

  const body = await readTextLimited(request, maxBytes);
  if (!body.ok) {
    return body.reason === "too_large"
      ? { ok: false, status: 413, error: "The request body is too large." }
      : { ok: false, status: 400, error: "The request body could not be read." };
  }

  try {
    return { ok: true, value: JSON.parse(body.text) };
  } catch {
    return { ok: false, status: 400, error: "The request body is not valid JSON." };
  }
}

/**
 * Fixed-window counter kept in MongoDB so every instance shares it.
 *
 * ponytail: one write per limited request. Fine at this volume; swap for a
 * Redis/edge limiter when traffic makes the extra round trip matter.
 */
export async function isRateLimited(
  bucket: string,
  key: string,
  limit: number,
  windowSeconds: number,
) {
  const windowStart = Math.floor(Date.now() / (windowSeconds * 1000));
  const id = `${bucket}:${key}:${windowStart}`;
  const expiresAt = new Date((windowStart + 1) * windowSeconds * 1000 + 60_000);

  try {
    const db = await getDb();
    const result = await db.collection<{ _id: string; count: number }>("rate_limits").findOneAndUpdate(
      { _id: id },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
      { upsert: true, returnDocument: "after", projection: { count: 1 } },
    );
    return (result?.count ?? 1) > limit;
  } catch {
    // Fail open: a throttling outage must not take the app down.
    return false;
  }
}
