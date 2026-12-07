import { type NextRequest, NextResponse } from "next/server";
import { AuthError } from "./auth";
import { StoreError } from "./store-service";

export async function parseJsonBody<T extends Record<string, unknown>>(
  request: NextRequest
): Promise<T> {
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    throw new StoreError("Invalid JSON request body.", 400);
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new StoreError("Request body must be a JSON object.", 400);
  }

  return parsed as T;
}

export function parsePositiveInt(value: unknown, label: string): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new StoreError(`Invalid ${label}.`, 400);
  }
  return num;
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof AuthError || error instanceof StoreError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }

  console.error("Unexpected API error:", error);
  return NextResponse.json(
    { error: "Internal server error." },
    { status: 500 }
  );
}
