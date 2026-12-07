import StorefrontClient from "@/components/StorefrontClient";
import { getCurrentUser } from "@/lib/auth";
import {
  getCart,
  listCategories,
  listProducts,
  listUserOrders,
} from "@/lib/store-service";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  const products = listProducts();
  const categories = listCategories();
  const cart = user ? getCart(user.id) : { items: [], total_cents: 0 };
  const orders = user ? listUserOrders(user.id) : [];

  return (
    <StorefrontClient
      initialUser={user}
      initialProducts={products}
      categories={categories}
      initialCart={cart}
      initialOrders={orders}
    />
  );
}
