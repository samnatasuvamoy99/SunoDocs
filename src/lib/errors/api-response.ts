import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { AppError } from "@/lib/errors/app-error";
import { SarvamError } from "@/lib/sarvam/errors";
import { StorageError } from "@/lib/storage/storage-errors";
import { ZodError } from "zod";

export function apiSuccess<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status });
}

export function handleApiError(error: unknown) {
  // Let Next.js handle internal prerender/dynamic bailout & redirect signals cleanly
  unstable_rethrow(error);

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: error.issues[0]?.message ?? "Invalid request payload.",
          details: error.flatten(),
        },
      },
      { status: 422 }
    );
  }

  if (
    error instanceof AppError ||
    error instanceof StorageError ||
    error instanceof SarvamError
  ) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      },
      { status: error.statusCode }
    );
  }

  console.error("[API_ERROR]", error instanceof Error ? error.message : error);
  return NextResponse.json(
    {
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred. Please try again.",
      },
    },
    { status: 500 }
  );
}
