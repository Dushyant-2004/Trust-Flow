import type { TrustflowRole } from "@/lib/web3/use-trustflow-role";

export type AuthSession = {
  authenticated: boolean;
  email?: string;
  role?: TrustflowRole;
  wallet?: string | null;
  emailVerified?: boolean;
  walletVerified?: boolean;
};

type ApiBody = { error?: unknown; [key: string]: unknown };

async function readJson(response: Response): Promise<ApiBody> {
  try {
    return (await response.json()) as ApiBody;
  } catch {
    return {};
  }
}

function apiError(body: ApiBody, fallback: string) {
  return typeof body.error === "string" && body.error ? body.error : fallback;
}

async function postJson(path: string, payload: unknown) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  return { ok: response.ok, body: await readJson(response) };
}

export async function fetchSession(): Promise<AuthSession> {
  const response = await fetch("/api/auth/session", { cache: "no-store" });
  if (!response.ok) throw new Error("Session lookup is unavailable.");
  return (await response.json()) as AuthSession;
}

export type SendOtpResult =
  | { ok: true; retryAfter: number }
  | { ok: false; message: string; retryAfter?: number };

export async function sendOtp(email: string): Promise<SendOtpResult> {
  const { ok, body } = await postJson("/api/auth/otp/send", { email });
  if (ok) {
    return {
      ok: true,
      retryAfter: typeof body.retryAfter === "number" ? body.retryAfter : 60,
    };
  }
  return {
    ok: false,
    message: apiError(body, "The code could not be sent. Try again."),
    ...(typeof body.retryAfter === "number"
      ? { retryAfter: body.retryAfter }
      : {}),
  };
}

export type AuthResult =
  | { ok: true; email?: string }
  | { ok: false; message: string; role?: TrustflowRole };

export async function verifyOtp(input: {
  email: string;
  code: string;
  role: TrustflowRole;
}): Promise<AuthResult> {
  const { ok, body } = await postJson("/api/auth/otp/verify", input);
  if (ok) return { ok: true };
  return {
    ok: false,
    message: apiError(body, "The code could not be verified. Try again."),
    ...(body.role === "client" || body.role === "freelancer"
      ? { role: body.role }
      : {}),
  };
}

export async function verifyGoogle(input: {
  credential: string;
  role: TrustflowRole;
}): Promise<AuthResult> {
  const { ok, body } = await postJson("/api/auth/google", input);
  if (ok) {
    const session = body.session as { email?: unknown } | undefined;
    return typeof session?.email === "string"
      ? { ok: true, email: session.email }
      : { ok: true };
  }
  return {
    ok: false,
    message: apiError(body, "Google sign-in failed. Try the email code instead."),
  };
}

export type WalletAuthResult =
  | { ok: true; wallet: string }
  | { ok: false; message: string; role?: TrustflowRole };

export async function verifyWallet(input: {
  address: string;
  nonce: string;
  signature: string;
}): Promise<WalletAuthResult> {
  const { ok, body } = await postJson("/api/auth/wallet", input);
  if (ok && typeof body.wallet === "string") {
    return { ok: true, wallet: body.wallet };
  }
  return {
    ok: false,
    message: apiError(body, "The wallet could not be verified. Try again."),
    ...(body.role === "client" || body.role === "freelancer"
      ? { role: body.role }
      : {}),
  };
}
