import { createHmac } from "node:crypto";

/**
 * Pure OTP helpers with no database or Next.js imports, so the hashing can be
 * tested directly and reused by the route layer.
 */

export const OTP_TTL_MS = 5 * 60_000;
export const OTP_TTL_MINUTES = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

const MIN_SECRET_LENGTH = 32;

export function normalizeEmail(raw: string) {
  return raw.trim().toLowerCase();
}

export function isEmail(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
  );
}

export function hasAuthSecret() {
  return (process.env.AUTH_SECRET?.trim().length ?? 0) >= MIN_SECRET_LENGTH;
}

function authSecret() {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error("AUTH_SECRET is not configured.");
  }
  return secret;
}

/**
 * Codes are never stored or returned in plain text. The HMAC uses a server
 * secret, so a database dump alone cannot brute-force the six digits.
 */
export function hashOtpCode(email: string, salt: string, code: string) {
  return createHmac("sha256", authSecret())
    .update(`${normalizeEmail(email)}:${salt}:${code}`)
    .digest("hex");
}
