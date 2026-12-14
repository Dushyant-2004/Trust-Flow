"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { CheckCircle2, Loader2, Upload } from "lucide-react";
import { ProfileAvatar } from "@/components/profile/avatar";
import {
  MAX_COMPANY_LENGTH,
  MAX_FULL_NAME_LENGTH,
  MAX_INDUSTRY_LENGTH,
  MAX_LOCATION_LENGTH,
  validateClientProfile,
  type ClientProfile,
  type ClientProfileErrors,
} from "@/lib/client-profile";
import { saveClientProfile } from "@/lib/client-profile-client";
import { MAX_AVATAR_CHARS, MAX_BIO_LENGTH } from "@/lib/freelancer-profile";
import { cn } from "@/lib/utils";

const inputClass =
  "h-11 w-full rounded-xl border border-tf-ink/15 bg-tf-ink/[0.04] px-3 text-sm text-tf-ink placeholder:text-tf-muted focus:border-tf-accent focus:outline-none disabled:opacity-60";
const invalidClass = "border-rose-300/60";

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

export function ClientProfileForm({
  initial,
  mode,
}: {
  initial: ClientProfile | null;
  mode: "create" | "edit";
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState({
    fullName: initial?.fullName ?? "",
    username: initial?.username ?? "",
    title: initial?.title ?? "",
    bio: initial?.bio ?? "",
    company: initial?.company ?? "",
    industry: initial?.industry ?? "",
    location: initial?.location ?? "",
    websiteUrl: initial?.websiteUrl ?? "",
    linkedinUrl: initial?.linkedinUrl ?? "",
    avatarUrl: initial?.avatarUrl ?? "",
  });
  const [errors, setErrors] = useState<ClientProfileErrors>({});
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

    const validated = validateClientProfile({
      fullName: values.fullName,
      username: values.username,
      title: values.title,
      bio: values.bio,
      company: values.company,
      industry: values.industry,
      location: values.location,
      websiteUrl: values.websiteUrl,
      linkedinUrl: values.linkedinUrl,
      avatarUrl: values.avatarUrl,
    });
    if (!validated.ok) {
      setErrors(validated.errors);
      setBanner("Check the highlighted fields and try again.");
      return;
    }

    setSaving(true);
    try {
      const result = await saveClientProfile(validated.value);
      if (!result.ok) {
        setErrors(result.errors ?? {});
        setBanner(result.message);
        return;
      }
      router.push("/client/profile");
      router.refresh();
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
        <p className="eyebrow">Client profile</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-tf-ink sm:text-3xl">
          {mode === "create" ? "Create your client profile" : "Edit your profile"}
        </h2>
        <p className="mt-2 max-w-[62ch] text-base leading-7 text-tf-muted">
          Freelancers see this profile when they receive your chat requests and
          negotiate a deal with you. Identity is tied to your verified account, so
          nobody else can edit it.
        </p>
      </div>

      <form className="surface-card rounded-2xl p-5 sm:p-7" onSubmit={handleSubmit}>
        <div className="flex flex-wrap items-center gap-4">
          <ProfileAvatar
            className="size-24 text-2xl"
            name={values.fullName || values.username}
            src={values.avatarUrl}
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-tf-ink">Profile photo</p>
            <p className="mt-1 text-xs leading-5 text-tf-muted">
              Optional. Square image, downscaled to 192px. PNG, JPEG or WebP.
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
          <Field error={errors.fullName} label="Full name">
            <input
              aria-invalid={Boolean(errors.fullName) || undefined}
              autoComplete="name"
              className={cn(inputClass, errors.fullName && invalidClass)}
              disabled={busy}
              maxLength={MAX_FULL_NAME_LENGTH}
              onChange={(event) => update("fullName", event.target.value)}
              placeholder="Avery Shah"
              value={values.fullName}
            />
          </Field>

          <Field
            error={errors.username}
            hint="Shown on your public profile"
            label="TRUSTFLOW username"
          >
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
              placeholder="Founder, product studio"
              value={values.title}
            />
          </Field>

          <Field error={errors.company} hint="Optional" label="Company or organization">
            <input
              aria-invalid={Boolean(errors.company) || undefined}
              className={cn(inputClass, errors.company && invalidClass)}
              disabled={busy}
              maxLength={MAX_COMPANY_LENGTH}
              onChange={(event) => update("company", event.target.value)}
              placeholder="Northwind Labs"
              value={values.company}
            />
          </Field>

          <Field error={errors.industry} hint="Optional" label="Industry">
            <input
              aria-invalid={Boolean(errors.industry) || undefined}
              className={cn(inputClass, errors.industry && invalidClass)}
              disabled={busy}
              maxLength={MAX_INDUSTRY_LENGTH}
              onChange={(event) => update("industry", event.target.value)}
              placeholder="Fintech"
              value={values.industry}
            />
          </Field>

          <Field error={errors.location} hint="Optional" label="Country or location">
            <input
              aria-invalid={Boolean(errors.location) || undefined}
              className={cn(inputClass, errors.location && invalidClass)}
              disabled={busy}
              maxLength={MAX_LOCATION_LENGTH}
              onChange={(event) => update("location", event.target.value)}
              placeholder="Bengaluru, India"
              value={values.location}
            />
          </Field>

          <Field
            className="sm:col-span-2"
            error={errors.bio}
            hint={`${values.bio.trim().length}/${MAX_BIO_LENGTH}`}
            label="About the company and the work"
          >
            <textarea
              aria-invalid={Boolean(errors.bio) || undefined}
              className={cn(
                inputClass,
                "min-h-28 resize-y py-3",
                errors.bio && invalidClass,
              )}
              disabled={busy}
              maxLength={MAX_BIO_LENGTH}
              onChange={(event) => update("bio", event.target.value)}
              placeholder="What your team builds, how you scope projects and what you look for in a freelancer."
              value={values.bio}
            />
          </Field>

          <Field error={errors.websiteUrl} hint="Optional" label="Website">
            <input
              aria-invalid={Boolean(errors.websiteUrl) || undefined}
              className={cn(inputClass, errors.websiteUrl && invalidClass)}
              disabled={busy}
              inputMode="url"
              onChange={(event) => update("websiteUrl", event.target.value)}
              placeholder="https://yourcompany.com"
              type="url"
              value={values.websiteUrl}
            />
          </Field>

          <Field error={errors.linkedinUrl} hint="Optional" label="LinkedIn">
            <input
              aria-invalid={Boolean(errors.linkedinUrl) || undefined}
              className={cn(inputClass, errors.linkedinUrl && invalidClass)}
              disabled={busy}
              inputMode="url"
              onChange={(event) => update("linkedinUrl", event.target.value)}
              placeholder="https://linkedin.com/in/you"
              type="url"
              value={values.linkedinUrl}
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
            {saving
              ? "Saving profile…"
              : mode === "create"
                ? "Save and continue"
                : "Save changes"}
          </button>
          {mode === "edit" ? (
            <Link
              className="inline-flex h-11 items-center rounded-xl border border-tf-ink/15 px-5 text-sm font-medium text-tf-muted transition hover:text-tf-ink"
              href="/client/profile"
            >
              Cancel
            </Link>
          ) : (
            <p className="text-xs leading-5 text-tf-muted">
              Required before you can send chat requests or propose deals.
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
