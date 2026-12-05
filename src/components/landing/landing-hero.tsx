"use client";

import { useState } from "react";
import HelixRibbonHero, {
  type HelixRibbonHeroProps,
} from "@/components/ui/helix-ribbon-hero";
import { SignInDialog } from "@/components/auth/sign-in-dialog";

/**
 * The hero's Sign In control is a real button, so it can open the onboarding
 * dialog instead of navigating. `/signin` still exists for direct links.
 */
export function LandingHero(
  props: Omit<HelixRibbonHeroProps, "signIn" | "onSignIn">,
) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <HelixRibbonHero
        {...props}
        onSignIn={() => setOpen(true)}
        signIn={{ label: "Sign In", href: "/signin" }}
      />
      <SignInDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
