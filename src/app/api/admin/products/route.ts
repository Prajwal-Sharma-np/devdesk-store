import { NextRequest, NextResponse } from "next/server";
import { handleApiError, parseJsonBody } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth";
import { createProduct, listProducts } from "@/lib/store-service";

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json({
      products: listProducts(undefined, undefined, true),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await parseJsonBody<{
      name?: unknown;
      description?: unknown;
      priceDollars?: unknown;
      category?: unknown;
      stock?: unknown;
      badge?: unknown;
      active?: unknown;
    }>(request);

    const priceCents = Math.round(Number(body.priceDollars) * 100);
    const product = createProduct({
      name: typeof body.name === "string" ? body.name : "",
      description: typeof body.description === "string" ? body.description : "",
      priceCents,
      category: typeof body.category === "string" ? body.category : "",
      stock: Number(body.stock),
      badge: typeof body.badge === "string" ? body.badge : "📦",
      active: typeof body.active === "boolean" ? body.active : true,
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
