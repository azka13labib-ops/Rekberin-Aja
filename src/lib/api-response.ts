import { NextResponse } from "next/server";
import type { ZodError } from "zod";

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "SAME_PARTY"
  | "UNAUTHORIZED"
  | "INVALID_SIGNATURE"
  | "FORBIDDEN"
  | "BLACKLISTED"
  | "NOT_FOUND"
  | "INVALID_STATE"
  | "ROOM_OCCUPIED"
  | "COMPLETE_CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function err(
  code: ApiErrorCode,
  message: string,
  status: number,
  details?: Record<string, unknown>
) {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    },
    { status }
  );
}

export function zodErr(error: ZodError) {
  const firstIssue = error.issues[0];
  return err(
    "VALIDATION_ERROR",
    firstIssue?.message ?? "Input tidak valid",
    400,
    {
      issues: error.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    }
  );
}
