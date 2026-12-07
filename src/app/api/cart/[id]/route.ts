import { NextRequest, NextResponse } from "next/server";
import {
  handleApiError,
  parseJsonBody,
  parsePositiveInt,
} from "@/lib/api-response";
import { requireUser } from "@/lib/auth";
import {
  getCart,
  removeCartItem,
  updateCartItemQuantity,
} from "@/lib/store-service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const cartItemId = parsePositiveInt(id, "cart item id");
    const body = await parseJsonBody<{ quantity?: unknown }>(request);

    const quantity = Number(body.quantity);
    updateCartItemQuantity(user.id, cartItemId, quantity);
    return NextResponse.json(getCart(user.id));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const cartItemId = parsePositiveInt(id, "cart item id");

    removeCartItem(user.id, cartItemId);
    return NextResponse.json(getCart(user.id));
  } catch (error) {
    return handleApiError(error);
  }
}
