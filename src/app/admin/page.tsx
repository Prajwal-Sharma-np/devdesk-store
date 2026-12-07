import Link from "next/link";
import AdminClient from "@/components/AdminClient";
import { getCurrentUser } from "@/lib/auth";
import {
  getAdminOverview,
  listAllOrders,
  listProducts,
} from "@/lib/store-service";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getCurrentUser();

  if (!user || user.role !== "admin") {
    return (
      <div className="page-shell">
        <div className="panel" style={{ maxWidth: 480, margin: "48px auto" }}>
          <div className="panel-header">
            <h2>Admin Access Required</h2>
          </div>
          <p className="cart-item-meta" style={{ marginBottom: 16 }}>
            You must be signed in with an administrator account to manage
            inventory, orders, and store analytics.
          </p>
          <Link href="/" className="btn-primary">
            ← Return to Storefront
          </Link>
        </div>
      </div>
    );
  }

  const products = listProducts(undefined, undefined, true);
  const orders = listAllOrders();
  const overview = getAdminOverview();

  return (
    <AdminClient
      user={user}
      initialProducts={products}
      initialOrders={orders}
      initialOverview={overview}
    />
  );
}
