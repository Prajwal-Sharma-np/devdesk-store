import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth";
import { getDatabaseSnapshot } from "@/lib/store-service";

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json(getDatabaseSnapshot());
  } catch (error) {
    return handleApiError(error);
  }
}
