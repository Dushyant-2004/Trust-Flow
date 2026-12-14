import { cn } from "@/lib/utils";

/**
 * Renders the stored profile photo or the person's initials. The photo is a
 * downscaled local data URL, so a plain `img` is the right tool here.
 */
export function ProfileAvatar({
  src,
  name,
  className,
}: {
  src?: string;
  name: string;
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

  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "TF";

  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-2xl bg-tf-accent/15 font-semibold text-tf-accent-soft",
        className,
      )}
    >
      {initials}
    </span>
  );
}
