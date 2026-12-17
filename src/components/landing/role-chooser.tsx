"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Briefcase, Laptop } from "lucide-react";
import { SignInDialog } from "@/components/auth/sign-in-dialog";
import { fetchSession } from "@/lib/auth/client";
import { resolvePostAuthPath } from "@/lib/auth/destination";
import {
  setTrustflowRole,
  type TrustflowRole,
} from "@/lib/web3/use-trustflow-role";

const roles: { value: TrustflowRole; label: string; description: string; icon: typeof Briefcase }[] = [
  {
    value: "client",
    label: "I'm a Client",
    description: "I hire freelancers, create escrow agreements and fund milestones.",
    icon: Briefcase,
  },
  {
    value: "freelancer",
    label: "I'm a Freelancer",
    description: "I accept projects, submit milestone work and receive payments.",
    icon: Laptop,
  },
];

/**
 * Entry point for the app. Picking a role opens the same onboarding dialog as
 * the hero button, with that role preselected. On-chain permissions always come
 * from the escrow record, never from the role picked here.
 */
export function RoleChooser() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<TrustflowRole>();
  const [checking, setChecking] = useState<TrustflowRole>();

  const chooseRole = async (value: TrustflowRole) => {
    if (checking) return;
    setChecking(value);
    try {
      const session = await fetchSession();
      if (
        session.authenticated &&
        session.role === value &&
        session.emailVerified &&
        session.walletVerified
      ) {
        setTrustflowRole(value);
        router.push(await resolvePostAuthPath(value));
        return;
      }
    } catch {
      // Session lookup failed; fall back to the onboarding dialog.
    } finally {
      setChecking(undefined);
    }
    setRole(value);
    setOpen(true);
  };

  return (
    <>
      <section
        id="roles"
        aria-labelledby="roles-heading"
        className="border-t border-[var(--home-line)] bg-[var(--home-bg)] text-[var(--home-fg)]"
      >
      <div className="w-full px-[clamp(16px,2.2vw,32px)] py-[clamp(48px,6vw,88px)]">
        <div className="mx-auto max-w-[1200px]">
          <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[var(--home-accent)]">
            Start here
          </p>
          <h2
            id="roles-heading"
            className="mt-3 text-[clamp(26px,3.2vw,42px)] font-semibold leading-tight tracking-tight"
          >
            How are you using TRUSTFLOW?
          </h2>
          <p className="mt-3 max-w-[62ch] text-[17px] leading-8 text-[var(--home-muted)]">
            This only changes what the dashboard shows you. Permissions always come
            from the escrow record on-chain, never from the role you pick.
          </p>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {roles.map(({ value, label, description, icon: Icon }) => (
              <button
                disabled={Boolean(checking)}
                key={value}
                type="button"
                onClick={() => void chooseRole(value)}
                className="group flex items-start gap-4 rounded-2xl border border-[var(--home-line)] bg-[var(--home-panel)] p-6 text-left transition-colors hover:border-[var(--home-accent)] hover:bg-[var(--home-tint)] focus-visible:border-[var(--home-accent)] focus-visible:outline-none"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-[var(--home-line)] text-[var(--home-accent)] transition-colors group-hover:border-[var(--home-accent)] group-hover:bg-[var(--home-tint)]">
                  <Icon aria-hidden className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-[20px] font-semibold">
                    {label}
                    <ArrowRight
                      aria-hidden
                      className="size-4 -translate-x-1 text-[var(--home-accent)] opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100"
                    />
                  </span>
                  <span className="mt-1 block text-[16px] leading-7 text-[var(--home-muted)]">
                    {description}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
      </section>
      <SignInDialog
        initialRole={role}
        onClose={() => setOpen(false)}
        open={open}
      />
    </>
  );
}
