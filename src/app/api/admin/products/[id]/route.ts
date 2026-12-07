import { NextRequest, NextResponse } from "next/server";
import {
  handleApiError,
  parseJsonBody,
  parsePositiveInt,
} from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth";
import { deleteProduct, updateProduct } from "@/lib/store-service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const productId = parsePositiveInt(id, "product id");
    const body = await parseJsonBody<{
      name?: unknown;
      description?: unknown;
      priceDollars?: unknown;
      category?: unknown;
      stock?: unknown;
      badge?: unknown;
      active?: unknown;
    }>(request);

    const product = updateProduct(productId, {
      name: typeof body.name === "string" ? body.name : undefined,
      description:
        typeof body.description === "string" ? body.description : undefined,
      priceCents:
        body.priceDollars !== undefined
          ? Math.round(Number(body.priceDollars) * 100)
          : undefined,
      category: typeof body.category === "string" ? body.category : undefined,
      stock: body.stock !== undefined ? Number(body.stock) : undefined,
      badge: typeof body.badge === "string" ? body.badge : undefined,
      active: typeof body.active === "boolean" ? body.active : undefined,
    });

    return NextResponse.json({ product });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const productId = parsePositiveInt(id, "product id");
    const result = deleteProduct(productId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
