"use client";

import { useEffect, useRef, useState } from "react";
import { Briefcase, Laptop } from "lucide-react";
import { OnboardingFlow } from "@/components/auth/onboarding-flow";
import type { TrustflowRole } from "@/lib/web3/use-trustflow-role";
import { cn } from "@/lib/utils";

const roleOptions = [
  { value: "client", label: "Client", icon: Briefcase },
  { value: "freelancer", label: "Freelancer", icon: Laptop },
] as const;

/**
 * The disc wipes for 700ms. It fully covers the card between ~38% and ~62% of
 * that at any card width, so the flow content swaps and the promo fades in at
 * 330ms — behind the wipe, never on screen at the same time as the outgoing form.
 */
const SWAP_MS = 330;

export type AuthSwitchCardProps = {
  initialRole?: TrustflowRole;
  onBusyChange?: (busy: boolean) => void;
  onDone?: () => void;
  className?: string;
};

/**
 * The sliding sign-in card. Shared by the /signin page and the landing modal so
 * the two surfaces cannot drift apart. Switching sides slides the violet disc
 * across the card; the flow content swaps only while the disc covers it, so the
 * outgoing form and the incoming promo copy are never on screen together.
 * Verification comes from the server session, never from this local state.
 */
export function AuthSwitchCard({
  initialRole,
  onBusyChange,
  onDone,
  className,
}: AuthSwitchCardProps) {
  const [role, setRole] = useState<TrustflowRole | undefined>(initialRole);
  const [flowRole, setFlowRole] = useState<TrustflowRole | undefined>(initialRole);
  const [preview, setPreview] = useState<TrustflowRole>("client");
  const [busy, setBusy] = useState(false);
  const swapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // No initial role means the flow starts on its "choose a role" step; the
  // card still shows the client side until a role is picked.
  const displayRole = role ?? "client";

  // Until a role is picked, the promo half alternates between the two pitches
  // so a visitor sees both. Once a role exists (card click or promo button),
  // it stays on that side.
  useEffect(() => {
    if (role) return;
    const timer = setInterval(
      () =>
        setPreview((current) => (current === "client" ? "freelancer" : "client")),
      4500,
    );
    return () => clearInterval(timer);
  }, [role]);

  // Normal mode advertises the other role; the chooser entry rotates both.
  const pitchRole = role
    ? displayRole === "client"
      ? "freelancer"
      : "client"
    : preview;

  useEffect(
    () => () => {
      if (swapTimer.current) clearTimeout(swapTimer.current);
    },
    [],
  );

  const handleBusyChange = (value: boolean) => {
    setBusy(value);
    onBusyChange?.(value);
  };

  const switchRole = (next: TrustflowRole) => {
    if (next === role || busy) return;
    setRole(next);
    if (swapTimer.current) clearTimeout(swapTimer.current);
    // ponytail: fixed delay tied to WIPE_MS; retune if the wipe duration changes.
    swapTimer.current = setTimeout(() => setFlowRole(next), SWAP_MS);
  };

  return (
    <div
      className={cn(
        "tf-auth-light relative isolate overflow-hidden rounded-[20px] bg-white shadow-[0_25px_50px_rgba(0,0,0,0.2)]",
        className,
      )}
    >
      {/* Narrow screens: the split panels collapse into a role switch. */}
      <div className="relative z-20 flex gap-2 border-b border-tf-ink/10 p-3 md:hidden">
        {roleOptions.map(({ value, label, icon: Icon }) => (
          <button
            aria-pressed={displayRole === value}
            className={cn(
              "inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
              displayRole === value
                ? "bg-tf-accent text-white shadow-sm"
                : "bg-tf-ink/[0.04] text-tf-muted hover:text-tf-ink",
            )}
            disabled={busy}
            key={value}
            onClick={() => switchRole(value)}
            type="button"
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
          </button>
        ))}
      </div>

      {/*
        The violet half: a disc wider than the card whose edge is the curve
        splitting it. Its width is relative so the wipe timing holds whether the
        card is 900px or 1400px wide, and it paints above the form so the wipe
        hides content mid-switch instead of layering text on text.
      */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute top-1/2 z-30 hidden aspect-square w-[160%] -translate-y-1/2 rounded-full bg-[linear-gradient(-45deg,#667eea_0%,#764ba2_100%)] transition-all duration-700 ease-in-out md:block",
          displayRole === "freelancer"
            ? "right-[52%] translate-x-full"
            : "right-[48%]",
        )}
      />

      <div
        className={cn(
          "relative z-20 px-5 py-8 sm:px-8 md:absolute md:top-1/2 md:w-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:px-12 md:py-12",
          flowRole === "freelancer" ? "md:left-[25%]" : "md:left-[75%]",
        )}
      >
        <div className="md:max-h-[min(600px,calc(86svh-7rem))] md:overflow-y-auto">
          <OnboardingFlow
            initialRole={flowRole}
            key={flowRole}
            onBusyChange={handleBusyChange}
            onDone={onDone}
            onRoleChange={switchRole}
            roleLocked
          />
        </div>
      </div>

      {/* Promo panel for the violet half; it fades in once the wipe settles. */}
      <div
        className={cn(
          "absolute inset-y-0 z-40 hidden w-1/2 animate-in flex-col items-center justify-center px-10 text-center text-white duration-200 delay-[330ms] fill-mode-both fade-in md:flex md:px-14",
          displayRole === "freelancer" ? "right-0" : "left-0",
        )}
        key={displayRole}
      >
        <div
          className="flex animate-in flex-col items-center duration-500 fade-in"
          key={pitchRole}
        >
          <h2 className="text-balance text-2xl font-semibold tracking-tight md:text-3xl">
            {pitchRole === "freelancer" ? "Looking for work?" : "Hiring for a project?"}
          </h2>
          <p className="mt-3 max-w-[17rem] text-sm leading-6 text-white/85 md:mt-4 md:max-w-[19rem] md:text-base md:leading-7">
            {pitchRole === "freelancer"
              ? "Take on projects with the budget already locked in escrow before you start."
              : "Fund the escrow up front and release payment milestone by milestone."}
          </p>
          <button
            className="mt-6 rounded-full border-2 border-white px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60 md:px-7 md:py-3 md:text-sm"
            disabled={busy}
            onClick={() => switchRole(pitchRole)}
            type="button"
          >
            {pitchRole === "freelancer" ? "I'm a freelancer" : "I'm a client"}
          </button>
        </div>
      </div>
    </div>
  );
}
