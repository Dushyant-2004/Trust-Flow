import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getDb, isBackendConfigured } from "@/lib/server/mongo";
import { hasAuthSecret } from "@/lib/server/otp-code";
import type { DbRole } from "@/lib/server/roles";

// `__Host-` keeps a compromised or sibling subdomain from writing a Domain
// cookie that shadows this one. The prefix requires Secure + Path=/ + no
// Domain, which the options below already guarantee in production.
const COOKIE_NAME =
  process.env.NODE_ENV === "production" ? "__Host-tf_session" : "tf_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60_000;

type SessionDoc = {
  /** SHA-256 of the cookie token, so a database leak cannot impersonate users. */
  _id: string;
  email: string;
  role: DbRole;
  wallet?: string;
  emailVerifiedAt: Date;
  walletVerifiedAt?: Date;
  createdAt: Date;
  expiresAt: Date;
};

export type Session = {
  id: string;
  email: string;
  role: DbRole;
  wallet?: string;
  emailVerifiedAt: Date;
  walletVerifiedAt?: Date;
};

/**
 * Email OTP needs a server secret, so the whole flow is off until one exists.
 * Mongo is already required by the rest of the backend.
 */
export function isAuthConfigured() {
  return isBackendConfigured() && hasAuthSecret();
}

export function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_TTL_MS / 1000,
} as const;

/** Creates a session for a verified email and sets the HttpOnly cookie. */
export async function createSession(input: { email: string; role: DbRole }) {
  const token = randomBytes(32).toString("hex");
  const now = new Date();
  const store = await cookies();
  const previous = store.get(COOKIE_NAME)?.value;
  const db = await getDb();

  await db.collection<SessionDoc>("sessions").insertOne({
    _id: hashSessionToken(token),
    email: input.email,
    role: input.role,
    emailVerifiedAt: now,
    createdAt: now,
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
  });

  // Rotate: a new token retires the one it replaces, so a copied cookie from an
  // earlier sign-in cannot keep a second live session for the same browser.
  if (previous && previous !== token && /^[0-9a-f]{64}$/.test(previous)) {
    await db
      .collection<SessionDoc>("sessions")
      .deleteOne({ _id: hashSessionToken(previous) })
      .catch(() => undefined);
  }

  store.set(COOKIE_NAME, token, cookieOptions);
  return token;
}

/** Reads the session cookie and returns the server-side record, or null. */
export async function getSession(): Promise<Session | null> {
  // Request-time only: the session check compares expiry against the clock, so
  // it must never run while a static shell is being prerendered.
  await connection();

  const store = await cookies();
  if (!isAuthConfigured()) return null;

  const token = store.get(COOKIE_NAME)?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;

  const db = await getDb();
  const doc = await db
    .collection<SessionDoc>("sessions")
    .findOne({ _id: hashSessionToken(token) });

  if (!doc || doc.expiresAt.getTime() <= Date.now()) return null;

  return {
    id: doc._id,
    email: doc.email,
    role: doc.role,
    wallet: doc.wallet,
    emailVerifiedAt: doc.emailVerifiedAt,
    walletVerifiedAt: doc.walletVerifiedAt,
  };
}

/** Marks the wallet verified on an existing session. */
export async function bindWalletToSession(
  sessionId: string,
  wallet: string,
) {
  const db = await getDb();
  await db.collection<SessionDoc>("sessions").updateOne(
    { _id: sessionId },
    { $set: { wallet, walletVerifiedAt: new Date() } },
  );
}

/** Deletes the session record and clears the cookie. */
export async function destroySession() {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;

  // Clear the cookie first: signing out must work even if the database is down.
  store.delete(COOKIE_NAME);

  if (token && /^[0-9a-f]{64}$/.test(token)) {
    try {
      const db = await getDb();
      await db
        .collection<SessionDoc>("sessions")
        .deleteOne({ _id: hashSessionToken(token) });
    } catch {
      // The server record expires on its own; the client token is already gone.
    }
  }
}
