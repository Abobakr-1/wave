import { NextResponse } from "next/server";
import { ApiError } from "./guard";

/** Uniform JSON error envelope for every API route. */
export function fail(status: number, code: string, message: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error: { code, message, ...extra } }, { status });
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

/** Translate thrown errors into consistent JSON responses. */
export function handleApiError(error: unknown) {
  if (error instanceof ApiError) {
    return fail(error.status, error.code, error.message);
  }
  console.error("[api] unhandled error", error);
  return fail(500, "internal_error", "Something went wrong. Please try again.");
}

export function parseId(value: string | undefined): number | null {
  if (!value) return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}
