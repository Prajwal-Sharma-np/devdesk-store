import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import {
  listCategories,
  listProducts,
  type ProductSort,
} from "@/lib/store-service";

const VALID_SORTS = new Set<ProductSort>([
  "featured",
  "price_asc",
  "price_desc",
  "name_asc",
]);

export async function GET(request: NextRequest) {
  try {
    const search = request.nextUrl.searchParams.get("search") ?? undefined;
    const category = request.nextUrl.searchParams.get("category") ?? undefined;
    const sortParam = request.nextUrl.searchParams.get("sort") as ProductSort | null;
    const sort: ProductSort =
      sortParam && VALID_SORTS.has(sortParam) ? sortParam : "featured";

    const products = listProducts(search, category, false, sort);
    const categories = listCategories();

    return NextResponse.json({ products, categories });
  } catch (error) {
    return handleApiError(error);
  }
}
