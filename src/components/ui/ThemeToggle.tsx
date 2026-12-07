"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "./cn";

/**
 * Light / dark theme switch.
 *
 * The initial class is applied by the inline script in the root layout so the
 * first paint already matches the stored preference; this component only keeps
 * the DOM, the button state and localStorage in sync afterwards.
 */

export const THEME_STORAGE_KEY = "wave-theme";

export type Theme = "light" | "dark";

/** Kept in sync with the inline bootstrap script in `app/layout.tsx`. */
export const THEME_INIT_SCRIPT = `(function(){try{
var k="${THEME_STORAGE_KEY}",s=localStorage.getItem(k),
d=s==="dark"||(s!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches),
r=document.documentElement;
r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light";r.dataset.theme=d?"dark":"light";
}catch(e){}})();`;

const META_COLOR = { light: "#121c36", dark: "#0b1220" } as const;

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
  root.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", META_COLOR[theme]);
}

export function ThemeToggle({
  className,
  label = "Toggle colour theme",
}: {
  className?: string;
  label?: string;
}) {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    const current = document.documentElement.classList.contains("dark") ? "dark" : "light";
    setTheme(current);
    applyTheme(current);
  }, []);

  const toggle = useCallback(() => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyTheme(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /* storage can be blocked; the theme still applies for this page. */
    }
  }, [theme]);

  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={theme === null ? undefined : isDark}
      aria-label={label}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={cn(
        "relative grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line",
        "bg-surface text-ink-700 transition-colors hover:border-navy-300 hover:text-navy-900",
        "dark:hover:border-navy-300 dark:hover:text-ink-900",
        className,
      )}
    >
      {/* Both glyphs are rendered and cross-faded so the control never jumps. */}
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
        width={17}
        height={17}
        className={cn(
          "absolute transition-all duration-200",
          isDark ? "scale-75 opacity-0" : "scale-100 opacity-100",
        )}
      >
        <circle cx="12" cy="12" r="4.2" />
        <path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4 17 7M7 17l-1.6 1.6" />
      </svg>
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
        width={17}
        height={17}
        className={cn(
          "absolute transition-all duration-200",
          isDark ? "scale-100 opacity-100" : "scale-75 opacity-0",
        )}
      >
        <path d="M20.5 14.4A8.6 8.6 0 0 1 9.6 3.5a8.7 8.7 0 1 0 10.9 10.9z" />
      </svg>
      <span className="sr-only">{isDark ? "Dark mode" : "Light mode"}</span>
    </button>
  );
}