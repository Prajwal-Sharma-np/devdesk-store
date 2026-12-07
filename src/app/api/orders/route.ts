import { NextRequest, NextResponse } from "next/server";
import { handleApiError, parseJsonBody } from "@/lib/api-response";
import { requireUser } from "@/lib/auth";
import { createOrderFromCart, listUserOrders } from "@/lib/store-service";

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json({ orders: listUserOrders(user.id) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await parseJsonBody<{
      customerName?: unknown;
      customerEmail?: unknown;
      shippingAddress?: unknown;
    }>(request);

    const customerName =
      typeof body.customerName === "string" ? body.customerName : user.name;
    const customerEmail =
      typeof body.customerEmail === "string" ? body.customerEmail : user.email;
    const shippingAddress =
      typeof body.shippingAddress === "string" ? body.shippingAddress : "";

    const order = createOrderFromCart(
      user.id,
      customerName,
      customerEmail,
      shippingAddress
    );
    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
