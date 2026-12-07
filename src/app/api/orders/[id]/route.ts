import { NextRequest, NextResponse } from "next/server";
import { handleApiError, parsePositiveInt } from "@/lib/api-response";
import { requireUser } from "@/lib/auth";
import { cancelUserOrder } from "@/lib/store-service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const orderId = parsePositiveInt(id, "order id");

    const order = cancelUserOrder(user.id, orderId);
    return NextResponse.json({ order });
  } catch (error) {
    return handleApiError(error);
  }
}
