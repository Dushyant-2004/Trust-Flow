"use client";

import Link from "next/link";
import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Loader2,
  Pencil,
  ShieldCheck,
  Upload,
  Wallet,
} from "lucide-react";
import {
  MAX_AVATAR_CHARS,
  validateFreelancerProfile,
  type FreelanceRateType,
  type FreelancerProfile,
  type ProfileErrors,
} from "@/lib/freelancer-profile";
import { saveFreelancerProfile } from "@/lib/freelancer-profile-client";
import { cn } from "@/lib/utils";
import { shortenAddress } from "@/lib/web3/wallet-utils";

type FreelancerProfileScreenProps = {
  email: string;
  wallet: string;
  initialProfile: FreelancerProfile | null;
};

export function FreelancerProfileScreen({
  email,
  wallet,
  initialProfile,
}: FreelancerProfileScreenProps) {
  const [profile, setProfile] = useState(initialProfile);
  const [editing, setEditing] = useState(!initialProfile);
  const [justSaved, setJustSaved] = useState(false);

  if (editing) {
    return (
      <ProfileForm
        email={email}
        initial={profile}
        onCancel={profile ? () => setEditing(false) : undefined}
        onSaved={(saved) => {
          setProfile(saved);
          setEditing(false);
          setJustSaved(true);
        }}
      />
    );
  }

  if (!profile) return null;

  return (
    <ProfileSummary
      email={email}
      justSaved={justSaved}
      onEdit={() => {
        setJustSaved(false);
        setEditing(true);
      }}
      profile={profile}
      wallet={wallet}
    />
  );
}

function AvatarPreview({
  src,
  username,
  className,
}: {
  src: string;
  username: string;
  className?: string;
}) {
  if (src) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element -- the photo is a local data URL */
      <img
        alt=""
        className={cn("shrink-0 rounded-2xl object-cover", className)}
        height={96}
        src={src}
        width={96}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-2xl bg-tf-accent/15 font-semibold text-tf-accent-soft",
        className,
      )}
    >
      {(username.trim().slice(0, 2) || "TF").toUpperCase()}
    </span>
  );
}

function Field({
  children,
  className,
  error,
  hint,
  label,
}: {
  children: ReactNode;
  className?: string;
  error?: string;
  hint?: string;
  label: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 flex items-baseline justify-between gap-3 text-sm font-medium text-tf-ink/85">
        {label}
        {hint && <span className="text-xs font-normal text-tf-muted">{hint}</span>}
      </span>
      {children}
      {error && <span className="mt-1 block text-xs text-rose-300">{error}</span>}
    </label>
  );
}

const inputClass =
  "h-11 w-full rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] px-3 text-sm text-tf-ink placeholder:text-tf-muted focus:border-tf-accent focus:outline-none disabled:opacity-60";
const invalidClass = "border-rose-300/60";

function ProfileForm({
  email,
  initial,
  onCancel,
  onSaved,
}: {
  email: string;
  initial: FreelancerProfile | null;
  onCancel?: () => void;
  onSaved: (profile: FreelancerProfile) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState({
    username: initial?.username ?? "",
    title: initial?.title ?? "",
    skillsText: initial?.skills.join(", ") ?? "",
    bio: initial?.bio ?? "",
    rateType: (initial?.rateType ?? "hourly") as FreelanceRateType,
    rateAmount: initial ? String(initial.rateAmount) : "",
    portfolioUrl: initial?.portfolioUrl ?? "",
    githubUrl: initial?.githubUrl ?? "",
    avatarUrl: initial?.avatarUrl ?? "",
  });
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [banner, setBanner] = useState("");
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

  const update = <Key extends keyof typeof values>(
    key: Key,
    value: (typeof values)[Key],
  ) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const handlePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setBanner("Choose a PNG, JPEG or WebP image.");
      return;
    }

    setBanner("");
    setPhotoBusy(true);
    try {
      const bitmap = await createImageBitmap(file);
      const size = 192;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas unavailable.");

      const scale = Math.max(size / bitmap.width, size / bitmap.height);
      const width = bitmap.width * scale;
      const height = bitmap.height * scale;
      context.drawImage(bitmap, (size - width) / 2, (size - height) / 2, width, height);
      bitmap.close();

      const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      if (dataUrl.length > MAX_AVATAR_CHARS) {
        setBanner("That photo is too large. Try a smaller image.");
        return;
      }
      update("avatarUrl", dataUrl);
    } catch {
      setBanner("That photo could not be read. Try another image.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBanner("");

    const payload = {
      username: values.username,
      title: values.title,
      skills: values.skillsText.split(",").map((skill) => skill.trim()),
      bio: values.bio,
      rateType: values.rateType,
      rateAmount: values.rateAmount,
      portfolioUrl: values.portfolioUrl,
      githubUrl: values.githubUrl,
      avatarUrl: values.avatarUrl,
    };

    const validated = validateFreelancerProfile(payload);
    if (!validated.ok) {
      setErrors(validated.errors);
      setBanner("Check the highlighted fields and try again.");
      return;
    }

    setSaving(true);
    try {
      const result = await saveFreelancerProfile(validated.value);
      if (!result.ok) {
        setErrors(result.errors ?? {});
        setBanner(result.message);
        return;
      }
      onSaved(result.profile);
    } catch {
      setBanner("The profile could not be saved. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || photoBusy;

  return (
    <div className="mx-auto max-w-[880px] space-y-5">
      <div>
        <p className="eyebrow">Freelancer profile</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink sm:text-3xl">
          {initial ? "Edit your profile" : "Create your freelancer profile"}
        </h2>
        <p className="mt-2 max-w-[62ch] text-base leading-7 text-tf-muted">
          Clients will see this when they pick a freelancer. It is tied to{" "}
          <span className="font-medium text-tf-ink/85">{email}</span> and your
          verified wallet, so no one can edit it for you.
        </p>
      </div>

      <form className="surface-card rounded-2xl p-5 sm:p-7" onSubmit={handleSubmit}>
        <div className="flex flex-wrap items-center gap-4">
          <AvatarPreview
            className="size-24 text-2xl"
            src={values.avatarUrl}
            username={values.username}
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-tf-ink">Profile photo</p>
            <p className="mt-1 text-xs leading-5 text-tf-muted">
              Square image, downscaled to 192px. PNG, JPEG or WebP.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input
                accept="image/png,image/jpeg,image/webp"
                aria-label="Upload profile photo"
                className="sr-only"
                onChange={(event) => void handlePhoto(event)}
                ref={fileRef}
                type="file"
              />
              <button
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] px-3 text-sm font-medium text-tf-ink transition hover:border-tf-ink/40 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
                type="button"
              >
                {photoBusy ? (
                  <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                ) : (
                  <Upload aria-hidden="true" className="size-4" />
                )}
                {values.avatarUrl ? "Change photo" : "Upload photo"}
              </button>
              {values.avatarUrl && (
                <button
                  className="inline-flex h-9 items-center rounded-xl px-3 text-sm font-medium text-tf-muted transition hover:text-tf-ink disabled:opacity-60"
                  disabled={busy}
                  onClick={() => update("avatarUrl", "")}
                  type="button"
                >
                  Remove
                </button>
              )}
            </div>
            {errors.avatarUrl && (
              <p className="mt-2 text-xs text-rose-300">{errors.avatarUrl}</p>
            )}
          </div>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <Field error={errors.username} label="TRUSTFLOW username">
            <span className="relative block">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-tf-muted">
                @
              </span>
              <input
                aria-invalid={Boolean(errors.username) || undefined}
                autoComplete="username"
                className={cn(inputClass, errors.username && invalidClass, "pl-7")}
                disabled={busy}
                maxLength={24}
                onChange={(event) => update("username", event.target.value)}
                placeholder="yourname"
                value={values.username}
              />
            </span>
          </Field>

          <Field error={errors.title} label="Professional title">
            <input
              aria-invalid={Boolean(errors.title) || undefined}
              className={cn(inputClass, errors.title && invalidClass)}
              disabled={busy}
              maxLength={80}
              onChange={(event) => update("title", event.target.value)}
              placeholder="Full-stack developer"
              value={values.title}
            />
          </Field>

          <Field error={errors.rateType ?? errors.rateAmount} label="Rate (USD)">
            <span className="flex gap-2">
              <select
                aria-label="Rate type"
                className={cn(inputClass, "w-36 shrink-0")}
                disabled={busy}
                onChange={(event) =>
                  update("rateType", event.target.value as FreelanceRateType)
                }
                value={values.rateType}
              >
                <option value="hourly">Per hour</option>
                <option value="project">Per project</option>
              </select>
              <span className="relative block flex-1">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-tf-muted">
                  $
                </span>
                <input
                  aria-invalid={
                    Boolean(errors.rateAmount || errors.rateType) || undefined
                  }
                  className={cn(
                    inputClass,
                    (errors.rateAmount || errors.rateType) && invalidClass,
                    "pl-7",
                  )}
                  disabled={busy}
                  inputMode="decimal"
                  min={0}
                  onChange={(event) => update("rateAmount", event.target.value)}
                  placeholder="45"
                  step="0.01"
                  type="number"
                  value={values.rateAmount}
                />
              </span>
            </span>
          </Field>

          <Field
            error={errors.skills}
            hint="Up to 12, comma separated"
            label="Skills"
          >
            <input
              aria-invalid={Boolean(errors.skills) || undefined}
              className={cn(inputClass, errors.skills && invalidClass)}
              disabled={busy}
              onChange={(event) => update("skillsText", event.target.value)}
              placeholder="Solidity, React, UX design"
              value={values.skillsText}
            />
          </Field>

          <Field
            className="sm:col-span-2"
            error={errors.bio}
            hint={`${values.bio.trim().length}/${500}`}
            label="Short bio"
          >
            <textarea
              aria-invalid={Boolean(errors.bio) || undefined}
              className={cn(
                inputClass,
                "min-h-28 resize-y py-3",
                errors.bio && invalidClass,
              )}
              disabled={busy}
              maxLength={500}
              onChange={(event) => update("bio", event.target.value)}
              placeholder="What you build, how you work, and the kind of projects you take on."
              value={values.bio}
            />
          </Field>

          <Field error={errors.portfolioUrl} hint="Optional" label="Portfolio URL">
            <input
              aria-invalid={Boolean(errors.portfolioUrl) || undefined}
              className={cn(inputClass, errors.portfolioUrl && invalidClass)}
              disabled={busy}
              inputMode="url"
              onChange={(event) => update("portfolioUrl", event.target.value)}
              placeholder="https://yourwork.com"
              type="url"
              value={values.portfolioUrl}
            />
          </Field>

          <Field error={errors.githubUrl} hint="Optional" label="GitHub URL">
            <input
              aria-invalid={Boolean(errors.githubUrl) || undefined}
              className={cn(inputClass, errors.githubUrl && invalidClass)}
              disabled={busy}
              inputMode="url"
              onChange={(event) => update("githubUrl", event.target.value)}
              placeholder="https://github.com/you"
              type="url"
              value={values.githubUrl}
            />
          </Field>
        </div>

        {banner && (
          <p
            className="mt-5 rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-3 text-sm leading-6 text-rose-200"
            role="alert"
          >
            {banner}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-tf-accent px-5 text-sm font-bold text-white transition hover:bg-tf-accent-soft disabled:cursor-not-allowed disabled:opacity-60"
            disabled={busy}
            type="submit"
          >
            {saving ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 aria-hidden="true" className="size-4" />
            )}
            {saving ? "Saving profile…" : initial ? "Save changes" : "Publish profile"}
          </button>
          {onCancel && (
            <button
              className="inline-flex h-11 items-center rounded-xl border border-tf-ink/15 px-5 text-sm font-medium text-tf-muted transition hover:text-tf-ink disabled:opacity-60"
              disabled={busy}
              onClick={onCancel}
              type="button"
            >
              Cancel
            </button>
          )}
          <p className="text-xs leading-5 text-tf-muted">
            Your wallet is already verified. Saving costs no gas.
          </p>
        </div>
      </form>
    </div>
  );
}

function formatRate(profile: FreelancerProfile) {
  const amount = profile.rateAmount.toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });
  return profile.rateType === "hourly" ? `$${amount}/hr` : `$${amount} per project`;
}

function ProfileSummary({
  profile,
  email,
  wallet,
  justSaved,
  onEdit,
}: {
  profile: FreelancerProfile;
  email: string;
  wallet: string;
  justSaved: boolean;
  onEdit: () => void;
}) {
  return (
    <div className="mx-auto max-w-[880px] space-y-5">
      {justSaved && (
        <div
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-300/25 bg-emerald-300/[0.08] p-4 text-emerald-200"
          role="status"
        >
          <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />
          <p className="text-sm leading-6">
            <span className="font-semibold">Profile complete.</span> It is saved
            against your verified account.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Freelancer profile</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink sm:text-3xl">
            {justSaved ? "You're ready to be hired" : "Your freelancer profile"}
          </h2>
          <p className="mt-2 max-w-[62ch] text-base leading-7 text-tf-muted">
            This is what clients will see when they choose a freelancer.
          </p>
        </div>
        <button
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] px-4 text-sm font-medium text-tf-ink transition hover:border-tf-ink/40"
          onClick={onEdit}
          type="button"
        >
          <Pencil aria-hidden="true" className="size-4" />
          Edit profile
        </button>
      </div>

      <article className="surface-card overflow-hidden rounded-2xl">
        <div className="border-b border-tf-ink/10 bg-[linear-gradient(135deg,rgba(108,92,246,0.22),rgba(118,75,162,0.16))] p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-5">
            <AvatarPreview
              className="size-20 text-xl ring-1 ring-white/15"
              src={profile.avatarUrl}
              username={profile.username}
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-tf-accent-soft">
                @{profile.username}
              </p>
              <h3 className="mt-0.5 text-xl font-semibold tracking-tight text-tf-ink sm:text-2xl">
                {profile.title}
              </h3>
              <p className="mt-1 text-sm text-tf-muted">{formatRate(profile)}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-300/10 px-3 py-1.5 text-xs font-semibold text-emerald-200">
              <ShieldCheck aria-hidden="true" className="size-3.5" />
              Verified wallet
            </span>
          </div>
        </div>

        <div className="space-y-6 p-5 sm:p-7">
          <p className="whitespace-pre-line text-sm leading-7 text-tf-ink/85">
            {profile.bio}
          </p>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-[0.16em] text-tf-muted">
              Skills
            </h4>
            <ul className="mt-2 flex flex-wrap gap-2">
              {profile.skills.map((skill) => (
                <li
                  className="rounded-full border border-tf-accent/30 bg-tf-accent/10 px-3 py-1 text-sm text-tf-accent-soft"
                  key={skill}
                >
                  {skill}
                </li>
              ))}
            </ul>
          </div>

          {(profile.portfolioUrl || profile.githubUrl) && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-[0.16em] text-tf-muted">
                Links
              </h4>
              <div className="mt-2 flex flex-wrap gap-3">
                {profile.portfolioUrl && (
                  <a
                    className="inline-flex items-center gap-2 rounded-xl border border-tf-ink/12 bg-tf-ink/[0.04] px-3 py-2 text-sm text-tf-ink transition hover:border-tf-ink/35"
                    href={profile.portfolioUrl}
                    rel="noreferrer noopener"
                    target="_blank"
                  >
                    <ExternalLink aria-hidden="true" className="size-4" />
                    Portfolio
                  </a>
                )}
                {profile.githubUrl && (
                  <a
                    className="inline-flex items-center gap-2 rounded-xl border border-tf-ink/12 bg-tf-ink/[0.04] px-3 py-2 text-sm text-tf-ink transition hover:border-tf-ink/35"
                    href={profile.githubUrl}
                    rel="noreferrer noopener"
                    target="_blank"
                  >
                    <GitBranch aria-hidden="true" className="size-4" />
                    GitHub
                  </a>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-tf-ink/10 pt-4 text-sm text-tf-muted">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck aria-hidden="true" className="size-4 text-emerald-300" />
              {email}
            </span>
            <span className="inline-flex items-center gap-2">
              <Wallet aria-hidden="true" className="size-4" />
              {shortenAddress(wallet)}
            </span>
          </div>
        </div>
      </article>

      <Link
        className="inline-flex h-11 items-center gap-2 rounded-xl bg-tf-accent px-5 text-sm font-bold text-white transition hover:bg-tf-accent-soft"
        href="/freelancer"
      >
        Go to your dashboard
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  );
}
