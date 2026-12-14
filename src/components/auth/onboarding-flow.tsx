"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ClipboardEvent } from "react";
import { useAccount, useSignMessage } from "wagmi";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Laptop,
  Loader2,
  Mail,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { GoogleSignIn } from "@/components/auth/google-sign-in";
import {
  sendOtp,
  verifyGoogle,
  verifyOtp,
  verifyWallet,
} from "@/lib/auth/client";
import { useAuthSession } from "@/lib/auth/use-session";
import { fetchClientProfile } from "@/lib/client-profile-client";
import { fetchFreelancerProfile } from "@/lib/freelancer-profile-client";
import { requestRoleChallenge } from "@/lib/web3/role-claims";
import {
  setTrustflowRole,
  type TrustflowRole,
} from "@/lib/web3/use-trustflow-role";
import { useTrustflowWallet } from "@/lib/web3/use-trustflow-wallet";
import { getWalletErrorMessage, shortenAddress } from "@/lib/web3/wallet-utils";

type Step = "role" | "email" | "otp" | "wallet" | "success";

type VerifiedAccount = {
  email: string;
  role: TrustflowRole;
  wallet?: string;
};

export type OnboardingFlowProps = {
  initialRole?: TrustflowRole;
  /** Hide the "back to role" control when the host owns the role switch. */
  roleLocked?: boolean;
  /** Lets the host mirror a role picked on the in-flow role step. */
  onRoleChange?: (role: TrustflowRole) => void;
  onBusyChange?: (busy: boolean) => void;
  onDone?: () => void;
};

const roleOptions: {
  value: TrustflowRole;
  title: string;
  description: string;
  icon: typeof Briefcase;
}[] = [
  {
    value: "client",
    title: "Use TRUSTFLOW as a Client",
    description:
      "Hire freelancers, create escrow agreements and release milestone payments.",
    icon: Briefcase,
  },
  {
    value: "freelancer",
    title: "Use TRUSTFLOW as a Freelancer",
    description:
      "Accept projects, submit milestone work and receive escrowed payments.",
    icon: Laptop,
  },
];

const stepCopy: Record<Exclude<Step, "success">, { title: string; body: string }> = {
  role: {
    title: "Welcome to TRUSTFLOW",
    body: "Choose how you want to use TRUSTFLOW. This decides which dashboard opens; on-chain permissions always come from the escrow.",
  },
  email: {
    title: "Verify your email",
    body: "We send a six-digit code to confirm this address. It is used for sign-in only.",
  },
  otp: {
    title: "Enter your code",
    body: "The six-digit code expires after five minutes and can be used once.",
  },
  wallet: {
    title: "Connect your wallet",
    body: "Connect your wallet to securely access TRUSTFLOW and interact with blockchain escrow contracts.",
  },
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const emptyDigits = () => Array<string>(6).fill("");

function roleLabel(role: TrustflowRole) {
  return role === "client" ? "Client" : "Freelancer";
}

export function OnboardingFlow({
  initialRole,
  roleLocked,
  onRoleChange,
  onBusyChange,
  onDone,
}: OnboardingFlowProps) {
  const router = useRouter();
  const account = useAccount();
  const { signMessageAsync } = useSignMessage();
  const wallet = useTrustflowWallet();
  const sessionQuery = useAuthSession();

  const [step, setStep] = useState<Step>(initialRole ? "email" : "role");
  const [role, setRole] = useState<TrustflowRole | undefined>(initialRole);
  const [email, setEmail] = useState("");
  const [digits, setDigits] = useState<string[]>(emptyDigits);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const [continueBusy, setContinueBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [verified, setVerified] = useState<VerifiedAccount>();

  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const [resumed, setResumed] = useState(false);
  const code = digits.join("");
  const busy = sending || verifying || googleBusy || walletBusy;

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  // Restore the furthest completed step for a returning session. Adjusting
  // state during render (guarded by `resumed`) is React's supported way to
  // sync once from async data, and avoids an effect that renders twice. A
  // session whose wallet does not match the connected account falls back to
  // the wallet step: switching wallets requires re-verifying.
  //
  // Only resume for the role the visitor actually picked. Without this guard a
  // stored freelancer session hijacks a click on "I'm a Client" (and the navbar
  // role chooser), showing "Signing in as a Freelancer".
  if (!resumed && sessionQuery.data && initialRole) {
    const session = sessionQuery.data;
    const settled =
      account.status !== "connecting" && account.status !== "reconnecting";

    if (session.authenticated && session.role === initialRole && settled) {
      const walletMatches =
        Boolean(session.wallet) &&
        Boolean(account.address) &&
        session.wallet?.toLowerCase() === account.address?.toLowerCase();

      setResumed(true);
      setRole(session.role);
      if (session.email) setEmail(session.email);

      if (session.emailVerified && session.walletVerified && walletMatches) {
        setVerified({
          email: session.email ?? "",
          role: session.role,
          wallet: session.wallet ?? undefined,
        });
        setStep("success");
      } else {
        setStep("wallet");
      }
    }
  }

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const handleSend = async (isResend = false) => {
    setError("");
    setNotice("");
    if (!emailPattern.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }

    setSending(true);
    try {
      const result = await sendOtp(email.trim());
      if (!result.ok) {
        setError(result.message);
        if (result.retryAfter) setResendIn(result.retryAfter);
        return;
      }
      setDigits(emptyDigits());
      setResendIn(result.retryAfter);
      setStep("otp");
      setNotice(
        isResend
          ? `A new code is on its way to ${email.trim()}.`
          : `We emailed a six-digit code to ${email.trim()}.`,
      );
      setTimeout(() => inputs.current[0]?.focus(), 0);
    } catch {
      setError("The code could not be sent. Try again.");
    } finally {
      setSending(false);
    }
  };

  const handleVerify = async () => {
    if (!role) {
      setStep("role");
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setError("Enter all six digits.");
      return;
    }

    setVerifying(true);
    setError("");
    try {
      const result = await verifyOtp({ email: email.trim(), code, role });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setNotice("");
      await sessionQuery.refetch();
      setStep("wallet");
    } catch {
      setError("The code could not be verified. Try again.");
    } finally {
      setVerifying(false);
    }
  };

  const handleGoogle = async (credential: string) => {
    if (!role) {
      setStep("role");
      return;
    }
    setGoogleBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await verifyGoogle({ credential, role });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      if (result.email) setEmail(result.email);
      await sessionQuery.refetch();
      setStep("wallet");
    } catch {
      setError("Google sign-in failed. Use the email code instead.");
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleWallet = async () => {
    if (!role) return;
    if (!account.address) {
      setError("Connect MetaMask first.");
      return;
    }

    setWalletBusy(true);
    setError("");
    try {
      const { nonce, message } = await requestRoleChallenge(
        account.address,
        role,
      );

      let signature: `0x${string}`;
      try {
        signature = await signMessageAsync({ message });
      } catch (signError) {
        setError(getWalletErrorMessage(signError));
        return;
      }

      const result = await verifyWallet({
        address: account.address,
        nonce,
        signature,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }

      await sessionQuery.refetch();
      setVerified({ email: email.trim(), role, wallet: result.wallet });
      setStep("success");
    } catch (walletError) {
      setError(
        walletError instanceof Error && walletError.message
          ? walletError.message
          : "Wallet verification failed. Try again.",
      );
    } finally {
      setWalletBusy(false);
    }
  };

  const handleContinue = async () => {
    const finalRole = verified?.role ?? role;
    if (!finalRole || continueBusy) return;
    setTrustflowRole(finalRole);

    if (finalRole === "freelancer") {
      // New freelancers set up a profile before the dashboard. If the lookup
      // fails, the profile page still shows setup or the saved profile.
      setContinueBusy(true);
      let destination = "/freelancer/profile";
      try {
        const existing = await fetchFreelancerProfile();
        if (existing) destination = "/freelancer";
      } catch {
        // keep the profile page as the safe destination
      }
      onDone?.();
      router.push(destination);
      return;
    }

    // Clients need a public profile before anything can be shared with a
    // freelancer; the dashboard itself redirects here as a fallback.
    setContinueBusy(true);
    let destination = "/client/profile/create";
    try {
      const existing = await fetchClientProfile();
      if (existing) destination = "/dashboard";
    } catch {
      // keep profile creation as the safe destination
    }
    onDone?.();
    router.push(destination);
  };

  const setDigit = (index: number, raw: string) => {
    const value = raw.replace(/\D/g, "").slice(-1);
    setDigits((previous) => {
      const next = [...previous];
      next[index] = value;
      return next;
    });
    if (value && index < 5) inputs.current[index + 1]?.focus();
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);
    if (!pasted) return;
    event.preventDefault();
    const next = emptyDigits();
    pasted.split("").forEach((digit, index) => {
      next[index] = digit;
    });
    setDigits(next);
    inputs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const resetError = () => {
    setError("");
    setNotice("");
  };

  const copy = step === "success" ? undefined : stepCopy[step];

  return (
    <div>
      {step !== "success" && copy && (
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-tf-accent-soft">
            TRUSTFLOW
          </p>
          <h2
            className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink sm:text-[1.7rem] md:text-[1.85rem]"
            id="trustflow-auth-title"
          >
            {copy.title}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-tf-muted md:mt-3 md:text-[0.95rem] md:leading-7">
            {copy.body}
          </p>
        </div>
      )}

      {step === "role" && (
        <div className="mt-6 grid gap-3">
          {roleOptions.map(({ value, title, description, icon: Icon }) => (
            <button
              className="group flex items-start gap-4 rounded-2xl border border-tf-ink/12 bg-tf-ink/[0.03] p-4 text-left transition hover:border-tf-accent/60 hover:bg-tf-accent/[0.08] focus-visible:border-tf-accent focus-visible:outline-none"
              key={value}
              onClick={() => {
                setRole(value);
                onRoleChange?.(value);
                setError("");
                setNotice("");
                setStep("email");
              }}
              type="button"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-tf-ink/12 bg-tf-accent/10 text-tf-accent-soft">
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-base font-semibold text-tf-ink">
                  {title}
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4 text-tf-accent-soft opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100"
                  />
                </span>
                <span className="mt-1 block text-sm leading-6 text-tf-muted">
                  {description}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      {step === "email" && (
        <div className="mt-6 space-y-4">
          {role && !roleLocked && (
            <button
              className="inline-flex items-center gap-1.5 text-sm font-medium text-tf-muted transition hover:text-tf-ink"
              disabled={busy}
              onClick={() => {
                resetError();
                setStep("role");
              }}
              type="button"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              {roleLabel(role)}
            </button>
          )}

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-tf-ink/85 md:text-[0.95rem]">
              Email address
            </span>
            <span className="relative block">
              <Mail
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tf-muted md:size-[1.125rem]"
              />
              <input
                autoComplete="email"
                autoFocus
                className="h-11 w-full rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] pl-9 pr-3 text-sm text-tf-ink placeholder:text-tf-muted focus:border-tf-accent focus:outline-none md:h-12 md:pl-10 md:text-base"
                disabled={busy}
                onChange={(event) => setEmail(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void handleSend();
                }}
                placeholder="you@example.com"
                type="email"
                value={email}
              />
            </span>
          </label>

          <button
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-tf-accent px-4 text-sm font-bold text-white transition hover:bg-tf-accent-soft disabled:cursor-not-allowed disabled:opacity-60 md:h-12 md:text-[0.95rem]"
            disabled={busy}
            onClick={() => void handleSend()}
            type="button"
          >
            {sending ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <Mail aria-hidden="true" className="size-4" />
            )}
            {sending ? "Sending code…" : "Send code"}
          </button>

          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-tf-ink/10" />
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-tf-muted">
              Or continue with
            </span>
            <span className="h-px flex-1 bg-tf-ink/10" />
          </div>

          <GoogleSignIn
            disabled={busy}
            onCredential={(credential) => void handleGoogle(credential)}
            onUnavailable={() =>
              setNotice("Google sign-in could not load. Use the email code above.")
            }
          />
        </div>
      )}

      {step === "otp" && (
        <div className="mt-6 space-y-4">
          <button
            className="inline-flex items-center gap-1.5 text-sm font-medium text-tf-muted transition hover:text-tf-ink"
            disabled={busy}
            onClick={() => {
              resetError();
              setStep("email");
            }}
            type="button"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Change email
          </button>

          <div className="flex justify-between gap-1.5 sm:gap-2">
            {digits.map((digit, index) => (
              <input
                aria-label={`Digit ${index + 1} of 6`}
                autoComplete={index === 0 ? "one-time-code" : "off"}
                className="h-12 w-full rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] text-center text-lg font-semibold text-tf-ink focus:border-tf-accent focus:outline-none sm:h-14 sm:text-xl md:h-16 md:text-2xl"
                disabled={busy}
                inputMode="numeric"
                key={index}
                maxLength={1}
                onChange={(event) => setDigit(index, event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Backspace" && !digits[index] && index > 0) {
                    inputs.current[index - 1]?.focus();
                  }
                }}
                onPaste={handlePaste}
                ref={(element) => {
                  inputs.current[index] = element;
                }}
                value={digit}
              />
            ))}
          </div>

          <button
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-tf-accent px-4 text-sm font-bold text-white transition hover:bg-tf-accent-soft disabled:cursor-not-allowed disabled:opacity-60 md:h-12 md:text-[0.95rem]"
            disabled={busy || code.length !== 6}
            onClick={() => void handleVerify()}
            type="button"
          >
            {verifying ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <ShieldCheck aria-hidden="true" className="size-4" />
            )}
            {verifying ? "Verifying…" : "Verify code"}
          </button>

          <div className="flex items-center justify-between text-sm">
            <button
              className="font-medium text-tf-accent-soft transition hover:text-tf-ink disabled:cursor-not-allowed disabled:opacity-50"
              disabled={busy || resendIn > 0}
              onClick={() => void handleSend(true)}
              type="button"
            >
              {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
            </button>
            <span className="text-tf-muted">Sent to {email.trim()}</span>
          </div>
        </div>
      )}

      {step === "wallet" && (
        <div className="mt-6 space-y-4">
          <div className="rounded-xl border border-tf-ink/12 bg-tf-ink/[0.03] p-3 text-sm text-tf-muted">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 aria-hidden="true" className="size-4 text-emerald-300" />
              Email verified: {email.trim()}
            </span>
            {role && (
              <span className="mt-1 block">
                Signing in as a {roleLabel(role)}.
              </span>
            )}
          </div>

          {!account.isConnected ? (
            <button
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-tf-accent px-4 text-base font-bold text-white transition hover:bg-tf-accent-soft disabled:cursor-wait disabled:opacity-60"
              disabled={wallet.isConnecting}
              onClick={() => void wallet.connect()}
              type="button"
            >
              {wallet.isConnecting ? (
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <Wallet aria-hidden="true" className="size-4" />
              )}
              {wallet.isConnecting ? "Connecting…" : "Connect MetaMask"}
            </button>
          ) : wallet.isWrongNetwork ? (
            <button
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-tf-accent px-4 text-base font-bold text-white transition hover:bg-tf-accent-soft disabled:cursor-wait disabled:opacity-60"
              disabled={wallet.isSwitchingNetwork}
              onClick={() => void wallet.switchNetwork()}
              type="button"
            >
              {wallet.isSwitchingNetwork
                ? "Switching…"
                : "Switch to Arbitrum Sepolia"}
            </button>
          ) : (
            <>
              <p className="break-all rounded-xl border border-tf-ink/12 bg-tf-ink/[0.04] px-3 py-2.5 font-mono text-sm text-tf-ink/85">
                {account.address}
              </p>
              <button
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-tf-accent px-4 text-base font-bold text-white transition hover:bg-tf-accent-soft disabled:cursor-wait disabled:opacity-60"
                disabled={busy}
                onClick={() => void handleWallet()}
                type="button"
              >
                {walletBusy ? (
                  <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                ) : (
                  <ShieldCheck aria-hidden="true" className="size-4" />
                )}
                {walletBusy ? "Waiting for signature…" : "Sign & verify wallet"}
              </button>
              <p className="text-center text-xs leading-5 text-tf-muted">
                Signing costs no gas and cannot move funds. It only proves you
                own this wallet.
              </p>
            </>
          )}

          {wallet.actionError && (
            <p className="text-sm text-rose-200" role="alert">
              {wallet.actionError}
            </p>
          )}

          {account.isConnected && (
            <button
              className="mx-auto block text-sm font-medium text-tf-muted transition hover:text-tf-ink disabled:opacity-50"
              disabled={busy}
              onClick={() => void wallet.disconnect()}
              type="button"
            >
              Use a different wallet
            </button>
          )}
        </div>
      )}

      {step === "success" && verified && (
        <div className="space-y-5 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-emerald-300/30 bg-emerald-300/10 text-emerald-200">
            <CheckCircle2 aria-hidden="true" className="size-7" />
          </span>
          <div>
            <h2
              className="text-2xl font-semibold tracking-tight text-tf-ink md:text-[1.85rem]"
              id="trustflow-auth-title"
            >
              You&apos;re signed in
            </h2>
            <p className="mt-2 text-sm leading-6 text-tf-muted md:text-[0.95rem] md:leading-7">
              Email and wallet are verified. Continue to your{" "}
              {roleLabel(verified.role).toLowerCase()} dashboard.
            </p>
          </div>

          <ul className="space-y-2 rounded-xl border border-tf-ink/12 bg-tf-ink/[0.03] p-3 text-left text-sm">
            <li className="flex items-center gap-2 text-tf-ink/85">
              <CheckCircle2 aria-hidden="true" className="size-4 text-emerald-300" />
              Email verified
              <span className="ml-auto max-w-[55%] truncate text-tf-muted">
                {verified.email}
              </span>
            </li>
            <li className="flex items-center gap-2 text-tf-ink/85">
              <CheckCircle2 aria-hidden="true" className="size-4 text-emerald-300" />
              Wallet verified
              <span className="ml-auto font-mono text-tf-muted">
                {verified.wallet ? shortenAddress(verified.wallet) : "—"}
              </span>
            </li>
            <li className="flex items-center gap-2 text-tf-ink/85">
              <ShieldCheck aria-hidden="true" className="size-4 text-tf-accent-soft" />
              Role
              <span className="ml-auto text-tf-muted">
                {roleLabel(verified.role)}
              </span>
            </li>
          </ul>

          <button
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-tf-accent px-4 text-base font-bold text-white transition hover:bg-tf-accent-soft disabled:cursor-not-allowed disabled:opacity-60"
            disabled={continueBusy}
            onClick={() => void handleContinue()}
            type="button"
          >
            {continueBusy ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <ArrowRight aria-hidden="true" className="size-4" />
            )}
            {continueBusy
              ? "Opening…"
              : verified.role === "freelancer"
                ? "Continue"
                : "Continue to dashboard"}
          </button>
        </div>
      )}

      {error && (
        <p
          className="mt-4 rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-3 text-sm leading-6 text-rose-200"
          role="alert"
        >
          {error}
        </p>
      )}
      {!error && notice && (
        <p
          className="mt-4 rounded-xl border border-tf-ink/12 bg-tf-ink/[0.04] p-3 text-sm leading-6 text-tf-muted"
          role="status"
        >
          {notice}
        </p>
      )}
    </div>
  );
}
