import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { getDb } from "@/lib/server/mongo";
import {
  hashOtpCode,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_MS,
} from "@/lib/server/otp-code";

export {
  isEmail,
  normalizeEmail,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_MINUTES,
  OTP_TTL_MS,
} from "@/lib/server/otp-code";

const MAX_ATTEMPTS = 5;

type OtpDoc = {
  /** Normalized email address. One active code per address. */
  _id: string;
  codeHash: string;
  salt: string;
  attempts: number;
  sentAt: Date;
  expiresAt: Date;
};

function matches(hash: string, email: string, salt: string, code: string) {
  const expected = Buffer.from(hashOtpCode(email, salt, code), "hex");
  const stored = Buffer.from(hash, "hex");
  return expected.length === stored.length && timingSafeEqual(expected, stored);
}

export type IssueOtpResult =
  | { ok: true; code: string }
  | { ok: false; retryAfter: number };

/** Creates (or replaces) the active code for an address, honouring the cooldown. */
export async function issueOtp(email: string): Promise<IssueOtpResult> {
  const db = await getDb();
  const now = Date.now();
  const existing = await db.collection<OtpDoc>("email_otps").findOne({ _id: email });

  if (existing) {
    const elapsed = now - existing.sentAt.getTime();
    if (elapsed < OTP_RESEND_COOLDOWN_SECONDS * 1000) {
      return {
        ok: false,
        retryAfter: Math.ceil(
          (OTP_RESEND_COOLDOWN_SECONDS * 1000 - elapsed) / 1000,
        ),
      };
    }
  }

  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const salt = randomBytes(16).toString("hex");

  await db.collection<OtpDoc>("email_otps").replaceOne(
    { _id: email },
    {
      codeHash: hashOtpCode(email, salt, code),
      salt,
      attempts: 0,
      sentAt: new Date(now),
      expiresAt: new Date(now + OTP_TTL_MS),
    },
    { upsert: true },
  );

  return { ok: true, code };
}

/** Removes the code so a failed email send does not block the next attempt. */
export async function deleteOtp(email: string) {
  const db = await getDb();
  await db.collection<OtpDoc>("email_otps").deleteOne({ _id: email });
}

export type VerifyOtpResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

/**
 * Verifies a code in constant time, burns it on success, and counts wrong
 * attempts so a six-digit code cannot be guessed in bulk.
 */
export async function verifyOtp(
  email: string,
  code: string,
): Promise<VerifyOtpResult> {
  const db = await getDb();
  const otps = db.collection<OtpDoc>("email_otps");
  const doc = await otps.findOne({ _id: email });

  if (!doc) {
    return {
      ok: false,
      status: 400,
      error: "That code is no longer valid. Request a new one.",
    };
  }
  if (doc.expiresAt.getTime() <= Date.now()) {
    await otps.deleteOne({ _id: email });
    return {
      ok: false,
      status: 400,
      error: "That code expired. Request a new one.",
    };
  }
  if (doc.attempts >= MAX_ATTEMPTS) {
    await otps.deleteOne({ _id: email });
    return {
      ok: false,
      status: 429,
      error: "Too many incorrect attempts. Request a new code.",
    };
  }

  if (!matches(doc.codeHash, email, doc.salt, code)) {
    const updated = await otps.findOneAndUpdate(
      { _id: email, attempts: doc.attempts },
      { $inc: { attempts: 1 } },
      { returnDocument: "after", projection: { attempts: 1 } },
    );
    const attempts = updated?.attempts ?? doc.attempts + 1;
    const remaining = Math.max(0, MAX_ATTEMPTS - attempts);
    return {
      ok: false,
      status: 400,
      error:
        remaining > 0
          ? `That code is incorrect. ${remaining} attempt${remaining === 1 ? "" : "s"} left.`
          : "Too many incorrect attempts. Request a new code.",
    };
  }

  // Single use: whoever deletes the code wins, so a captured request cannot
  // verify the same address twice.
  const consumed = await otps.deleteOne({ _id: email, codeHash: doc.codeHash });
  if (consumed.deletedCount !== 1) {
    return {
      ok: false,
      status: 409,
      error: "That code was already used. Request a new one.",
    };
  }

  return { ok: true };
}
