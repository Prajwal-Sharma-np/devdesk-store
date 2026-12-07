import { NextRequest, NextResponse } from "next/server";
import {
  handleApiError,
  parseJsonBody,
  parsePositiveInt,
} from "@/lib/api-response";
import { requireUser } from "@/lib/auth";
import { addToCart, getCart } from "@/lib/store-service";

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json(getCart(user.id));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await parseJsonBody<{
      productId?: unknown;
      quantity?: unknown;
    }>(request);

    const productId = parsePositiveInt(body.productId, "product id");
    const quantity =
      body.quantity === undefined
        ? 1
        : parsePositiveInt(body.quantity, "quantity");

    addToCart(user.id, productId, quantity);
    return NextResponse.json(getCart(user.id), { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
