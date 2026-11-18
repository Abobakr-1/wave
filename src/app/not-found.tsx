import Link from "next/link";
import { WaveMark } from "@/components/ui/Icon";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="max-w-md text-center">
        <WaveMark size={44} className="mx-auto" />
        <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.18em] text-cyan-700">
          404 — Not found
        </p>
        <h1 className="mt-2 font-display text-[26px] font-semibold text-navy-900">
          That page does not exist
        </h1>
        <p className="mt-2.5 text-[13px] leading-relaxed text-ink-500">
          The address may have changed, or the record you were looking for has been
          removed.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-[10px] bg-navy-900 px-4 text-sm font-medium text-white hover:bg-navy-800"
          >
            Go to homepage
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center rounded-[10px] border border-line bg-white px-4 text-sm font-medium text-navy-800 hover:border-navy-300"
          >
            Open dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}