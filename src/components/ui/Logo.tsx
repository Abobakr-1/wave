import Image from "next/image";
import Link from "next/link";
import { cn } from "@/components/ui/cn";

/**
 * The WAVE brand lockup: artwork plus optional wordmark.
 *
 * The artwork is a wide, transparent PNG so it sits on both the light
 * marketing header and the navy dashboard rail without a backing tile.
 */
export function LogoMark({
  height = 32,
  className = "",
  priority = false,
}: {
  height?: number;
  className?: string;
  priority?: boolean;
}) {
  // Intrinsic size of the trimmed master is 1765x1161.
  const width = Math.round((height * 1765) / 1161);

  return (
    <Image
      src="/logo.png"
      alt=""
      width={width}
      height={height}
      priority={priority}
      className={cn("w-auto shrink-0 select-none", className)}
      style={{ height }}
      aria-hidden="true"
    />
  );
}

/** Mark + wordmark, linked home. Used in the header, footer and sign-in page. */
export function Logo({
  height = 30,
  href = "/",
  wordmark = "WAVE",
  tagline,
  tone = "dark",
  priority = false,
  className = "",
}: {
  height?: number;
  href?: string | null;
  wordmark?: string | null;
  tagline?: string | null;
  tone?: "dark" | "light";
  priority?: boolean;
  className?: string;
}) {
  const content = (
    <>
      <LogoMark height={height} priority={priority} />
      {(wordmark || tagline) && (
        <span className="flex flex-col leading-none">
          {wordmark && (
            <span
              className={cn(
                "font-display text-[15px] font-semibold tracking-[-0.02em]",
                // "light" = artwork on a dark rail; "dark" = artwork on page surface.
                tone === "light" ? "text-white" : "text-primary dark:text-white",
              )}
            >
              {wordmark}
            </span>
          )}
          {tagline && (
            <span
              className={cn(
                "mt-1 text-[9.5px] font-medium uppercase tracking-[0.1em]",
                tone === "light" ? "text-white/45" : "text-ink-500",
              )}
            >
              {tagline}
            </span>
          )}
        </span>
      )}
    </>
  );

  const classes = cn("inline-flex items-center gap-2.5", className);

  if (!href) {
    return (
      <span className={classes}>
        {content}
      </span>
    );
  }

  return (
    <Link href={href} className={cn(classes, "group")} aria-label="WAVE home">
      {content}
    </Link>
  );
}