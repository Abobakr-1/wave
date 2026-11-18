"use client";

import { useEffect } from "react";
import { Icon } from "@/components/ui/Icon";

/**
 * Dashboard error boundary. Shows a recoverable state and deliberately does
 * not surface raw database errors to the browser.
 */
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[dashboard] render error", error);
  }, [error]);

  return (
    <div className="flex min-h-[50vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-red-50 text-red-600 ring-1 ring-inset ring-red-200">
          <Icon name="alert" size={24} />
        </span>
        <h1 className="mt-5 font-display text-[22px] font-semibold text-navy-900">
          This page could not be loaded
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-500">
          The dashboard was unable to read its data. This usually means the database
          connection is unavailable. Try again, or check the server configuration.
        </p>
        {error.digest && (
          <p className="mt-3 font-mono text-[10.5px] text-slate-400">
            Reference: {error.digest}
          </p>
        )}
        <div className="mt-6 flex justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800"
          >
            <Icon name="refresh" size={15} />
            Try again
          </button>
          <a
            href="/dashboard"
            className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line bg-white px-4 text-sm font-medium text-navy-800 hover:border-navy-300"
          >
            Back to overview
          </a>
        </div>
      </div>
    </div>
  );
}