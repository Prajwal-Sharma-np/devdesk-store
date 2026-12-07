import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth";
import { getAdminOverview } from "@/lib/store-service";

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json(getAdminOverview());
  } catch (error) {
    return handleApiError(error);
  }
}
