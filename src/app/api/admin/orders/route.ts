import { NextRequest, NextResponse } from "next/server";
import {
  handleApiError,
  parseJsonBody,
  parsePositiveInt,
} from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth";
import { listAllOrders, updateOrderStatus } from "@/lib/store-service";

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json({ orders: listAllOrders() });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await parseJsonBody<{
      orderId?: unknown;
      status?: unknown;
    }>(request);

    const orderId = parsePositiveInt(body.orderId, "order id");
    updateOrderStatus(
      orderId,
      typeof body.status === "string" ? body.status : ""
    );

    return NextResponse.json({ orders: listAllOrders() });
  } catch (error) {
    return handleApiError(error);
  }
}
