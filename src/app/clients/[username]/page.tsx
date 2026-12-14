import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ClientProfileCard } from "@/components/profile/client-profile-card";
import { getPublicClientProfile } from "@/lib/server/client-profiles";

export const metadata = {
  title: "Client profile",
};

// Public page: no session required, so it renders from the username alone.
export const instant = false;

export default async function PublicClientProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  // Resolve the route and database per request: keeping Mongo out of
  // prerendering also avoids the unstable-clock warning on dynamic pages.
  await connection();
  const { username } = await params;
  const profile = await getPublicClientProfile(username).catch(() => null);
  if (!profile) notFound();

  return (
    <main className="relative min-h-screen overflow-hidden px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-[880px] space-y-6">
        <Link
          className="inline-flex items-center gap-2 text-sm font-medium text-tf-muted transition hover:text-tf-ink"
          href="/dashboard"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to TRUSTFLOW
        </Link>

        <div>
          <p className="eyebrow">Client profile</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink sm:text-3xl">
            @{profile.username}
          </h1>
          <p className="mt-2 max-w-[62ch] text-base leading-7 text-tf-muted">
            A verified TRUSTFLOW client. Only the fields below are public — email,
            wallet and session data stay private.
          </p>
        </div>

        <ClientProfileCard profile={profile} />
      </div>
    </main>
  );
}
