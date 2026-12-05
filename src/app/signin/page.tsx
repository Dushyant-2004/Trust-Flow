import type { Metadata } from "next";
import { SignInPage } from "@/components/auth/sign-in-page";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Verify your email and wallet to open your TRUSTFLOW dashboard.",
};

export default function Page() {
  return <SignInPage />;
}
