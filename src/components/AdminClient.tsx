"use client";

import Link from "next/link";
import { useState } from "react";
import type { OrderWithItems, Product, PublicUser } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import type { AdminOverview } from "@/lib/store-service";

interface AdminClientProps {
  user: PublicUser;
  initialProducts: Product[];
  initialOrders: OrderWithItems[];
  initialOverview: AdminOverview;
}

interface EditableProduct {
  id: number;
  name: string;
  description: string;
  priceDollars: string;
  category: string;
  stock: string;
  badge: string;
  active: boolean;
}

function toEditable(product: Product): EditableProduct {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    priceDollars: (product.price_cents / 100).toFixed(2),
    category: product.category,
    stock: String(product.stock),
    badge: product.badge,
    active: product.active === 1,
  };
}

export default function AdminClient({
  user,
  initialProducts,
  initialOrders,
  initialOverview,
}: AdminClientProps) {
  const [activeTab, setActiveTab] = useState<
    "overview" | "items" | "orders" | "customers"
  >("overview");
  const [items, setItems] = useState<EditableProduct[]>(
    initialProducts.map(toEditable)
  );
  const [orders, setOrders] = useState<OrderWithItems[]>(initialOrders);
  const [overview, setOverview] = useState<AdminOverview>(initialOverview);

  const [itemFilter, setItemFilter] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");

  // New product form state
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("Hardware");
  const [newPrice, setNewPrice] = useState("19.99");
  const [newStock, setNewStock] = useState("15");
  const [newBadge, setNewBadge] = useState("📦");
  const [newDescription, setNewDescription] = useState("");
  const [creating, setCreating] = useState(false);

  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);

  async function refreshOverviewAndProducts() {
    try {
      const [overviewRes, productsRes] = await Promise.all([
        fetch("/api/admin/overview"),
        fetch("/api/admin/products"),
      ]);
      if (overviewRes.ok) {
        const data = (await overviewRes.json()) as AdminOverview;
        setOverview(data);
      }
      if (productsRes.ok) {
        const data = (await productsRes.json()) as { products: Product[] };
        setItems(data.products.map(toEditable));
      }
    } catch {
      // Keep current state if background refresh fails
    }
  }

  async function handleCreateProduct(event: React.FormEvent) {
    event.preventDefault();
    setCreating(true);
    setBanner(null);

    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          category: newCategory,
          priceDollars: Number(newPrice),
          stock: Number(newStock),
          badge: newBadge,
          description: newDescription,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setBanner({ type: "error", text: data.error ?? "Could not add item." });
        return;
      }

      setItems((prev) => [...prev, toEditable(data.product as Product)]);
      setNewName("");
      setNewDescription("");
      setBanner({
        type: "success",
        text: `Added "${data.product.name}" to catalog.`,
      });
      await refreshOverviewAndProducts();
    } catch {
      setBanner({
        type: "error",
        text: "Network error while creating product.",
      });
    } finally {
      setCreating(false);
    }
  }

  function updateDraft(
    id: number,
    field: keyof EditableProduct,
    value: string | boolean
  ) {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  }

  async function handleSaveProduct(draft: EditableProduct) {
    setSavingId(draft.id);
    setBanner(null);

    try {
      const res = await fetch(`/api/admin/products/${draft.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          description: draft.description,
          category: draft.category,
          priceDollars: Number(draft.priceDollars),
          stock: Number(draft.stock),
          badge: draft.badge,
          active: draft.active,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setBanner({ type: "error", text: data.error ?? "Update failed." });
        return;
      }

      setItems((prev) =>
        prev.map((item) =>
          item.id === draft.id ? toEditable(data.product as Product) : item
        )
      );
      setBanner({
        type: "success",
        text: `Saved changes for "${data.product.name}".`,
      });
      await refreshOverviewAndProducts();
    } catch {
      setBanner({
        type: "error",
        text: "Network error while saving product.",
      });
    } finally {
      setSavingId(null);
    }
  }

  async function handleDeleteProduct(id: number, name: string) {
    setSavingId(id);
    setBanner(null);

    try {
      const res = await fetch(`/api/admin/products/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (!res.ok) {
        setBanner({ type: "error", text: data.error ?? "Delete failed." });
        return;
      }

      if (data.mode === "archived") {
        setItems((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, active: false } : item
          )
        );
        setBanner({
          type: "success",
          text: `"${name}" has order history, so it was archived (hidden from storefront).`,
        });
      } else {
        setItems((prev) => prev.filter((item) => item.id !== id));
        setBanner({
          type: "success",
          text: `Removed "${name}" from catalog.`,
        });
      }

      await refreshOverviewAndProducts();
    } catch {
      setBanner({
        type: "error",
        text: "Network error while deleting product.",
      });
    } finally {
      setSavingId(null);
    }
  }

  async function handleOrderStatusChange(orderId: number, status: string) {
    setUpdatingOrderId(orderId);
    setBanner(null);

    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, status }),
      });
      const data = await res.json();

      if (!res.ok) {
        setBanner({
          type: "error",
          text: data.error ?? "Status update failed.",
        });
        return;
      }

      setOrders(data.orders);
      setBanner({
        type: "success",
        text: `Order #${orderId} updated to "${status}".`,
      });
      await refreshOverviewAndProducts();
    } catch {
      setBanner({
        type: "error",
        text: "Network error while updating order status.",
      });
    } finally {
      setUpdatingOrderId(null);
    }
  }

  const filteredItems = items.filter((item) => {
    const q = itemFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    );
  });

  const filteredOrders = orders.filter((order) =>
    orderStatusFilter === "all" ? true : order.status === orderStatusFilter
  );

  return (
    <div className="page-shell">
      <header className="topbar">
        <div className="brand">
          <h1>DevDesk Store Admin</h1>
          <p>
            Signed in as {user.name} ({user.email})
          </p>
        </div>

        <div className="topbar-actions">
          <Link href="/" className="btn-outline">
            ← Back to Storefront
          </Link>
        </div>
      </header>

      {banner && (
        <div
          className={`alert ${
            banner.type === "success" ? "alert-success" : "alert-error"
          }`}
          role="status"
        >
          <span>{banner.text}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setBanner(null)}
          >
            ✕
          </button>
        </div>
      )}

      <div className="tab-bar">
        <button
          type="button"
          className={`cat-btn ${activeTab === "overview" ? "active" : ""}`}
          onClick={() => {
            setActiveTab("overview");
            void refreshOverviewAndProducts();
          }}
        >
          Overview
        </button>
        <button
          type="button"
          className={`cat-btn ${activeTab === "items" ? "active" : ""}`}
          onClick={() => setActiveTab("items")}
        >
          Inventory ({items.length})
        </button>
        <button
          type="button"
          className={`cat-btn ${activeTab === "orders" ? "active" : ""}`}
          onClick={() => setActiveTab("orders")}
        >
          Orders ({orders.length})
        </button>
        <button
          type="button"
          className={`cat-btn ${activeTab === "customers" ? "active" : ""}`}
          onClick={() => {
            setActiveTab("customers");
            void refreshOverviewAndProducts();
          }}
        >
          Customers ({overview.customers.length})
        </button>
      </div>

      {activeTab === "overview" && (
        <div className="orders-list">
          <div className="kpi-grid">
            <div className="panel kpi-card">
              <span className="kpi-label">Net Revenue</span>
              <strong className="kpi-value">
                {formatPrice(overview.totalRevenueCents)}
              </strong>
            </div>
            <div className="panel kpi-card">
              <span className="kpi-label">Total Orders</span>
              <strong className="kpi-value">{overview.totalOrders}</strong>
              <span className="cart-item-meta">
                {overview.pendingFulfillmentCount} awaiting shipment
              </span>
            </div>
            <div className="panel kpi-card">
              <span className="kpi-label">Active Products</span>
              <strong className="kpi-value">
                {overview.activeProductsCount} / {overview.totalProductsCount}
              </strong>
              <span className="cart-item-meta">
                {overview.outOfStockCount} out of stock
              </span>
            </div>
            <div className="panel kpi-card">
              <span className="kpi-label">Registered Accounts</span>
              <strong className="kpi-value">{overview.customers.length}</strong>
            </div>
          </div>

          <section className="panel table-wrap">
            <div className="panel-header">
              <h2>Low Stock Alerts (≤ 5 units)</h2>
              <button
                type="button"
                className="btn-soft"
                onClick={() => setActiveTab("items")}
              >
                Manage Inventory
              </button>
            </div>
            {overview.lowStockProducts.length === 0 ? (
              <p className="empty-state">
                All active products have healthy stock levels.
              </p>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.lowStockProducts.map((p) => (
                    <tr key={p.id}>
                      <td>
                        {p.badge} <strong>{p.name}</strong>
                      </td>
                      <td>{p.category}</td>
                      <td>{formatPrice(p.price_cents)}</td>
                      <td>
                        <span className="stock low">
                          {p.stock === 0 ? "Out of stock" : `${p.stock} left`}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}

      {activeTab === "items" && (
        <div className="admin-grid">
          <section className="panel">
            <div className="panel-header">
              <h2>Add Product</h2>
            </div>
            <form className="form-stack" onSubmit={handleCreateProduct}>
              <input
                type="text"
                placeholder="Product name"
                required
                minLength={2}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <input
                type="text"
                placeholder="Category (e.g. Hardware)"
                required
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
              />
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="Price ($)"
                required
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
              />
              <input
                type="number"
                min="0"
                placeholder="Stock quantity"
                required
                value={newStock}
                onChange={(e) => setNewStock(e.target.value)}
              />
              <input
                type="text"
                placeholder="Emoji badge (e.g. 🖱️)"
                value={newBadge}
                onChange={(e) => setNewBadge(e.target.value)}
              />
              <textarea
                rows={3}
                placeholder="Product description"
                required
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
              />
              <button type="submit" className="btn-primary" disabled={creating}>
                {creating ? "Adding..." : "Add Product"}
              </button>
            </form>
          </section>

          <section className="panel table-wrap">
            <div className="panel-header">
              <h2>Catalog Inventory</h2>
              <input
                type="search"
                className="inline-input"
                style={{ maxWidth: 240 }}
                placeholder="Filter catalog..."
                value={itemFilter}
                onChange={(e) => setItemFilter(e.target.value)}
              />
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Badge</th>
                  <th>Name</th>
                  <th>Description</th>
                  <th>Category</th>
                  <th>Price ($)</th>
                  <th>Stock</th>
                  <th>Visible</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => (
                  <tr key={item.id}>
                    <td>#{item.id}</td>
                    <td>
                      <input
                        className="inline-input"
                        style={{ width: 48 }}
                        value={item.badge}
                        onChange={(e) =>
                          updateDraft(item.id, "badge", e.target.value)
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="inline-input"
                        style={{ minWidth: 140 }}
                        value={item.name}
                        onChange={(e) =>
                          updateDraft(item.id, "name", e.target.value)
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="inline-input"
                        style={{ minWidth: 180 }}
                        value={item.description}
                        onChange={(e) =>
                          updateDraft(item.id, "description", e.target.value)
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="inline-input"
                        style={{ minWidth: 100 }}
                        value={item.category}
                        onChange={(e) =>
                          updateDraft(item.id, "category", e.target.value)
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="inline-input"
                        style={{ width: 84 }}
                        value={item.priceDollars}
                        onChange={(e) =>
                          updateDraft(item.id, "priceDollars", e.target.value)
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        className="inline-input"
                        style={{ width: 68 }}
                        value={item.stock}
                        onChange={(e) =>
                          updateDraft(item.id, "stock", e.target.value)
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        checked={item.active}
                        onChange={(e) =>
                          updateDraft(item.id, "active", e.target.checked)
                        }
                      />
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className="btn-soft"
                          disabled={savingId === item.id}
                          onClick={() => void handleSaveProduct(item)}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="btn-danger"
                          disabled={savingId === item.id}
                          onClick={() =>
                            void handleDeleteProduct(item.id, item.name)
                          }
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {activeTab === "orders" && (
        <section className="panel table-wrap">
          <div className="panel-header">
            <h2>Customer Orders</h2>
            <select
              aria-label="Filter orders by status"
              className="inline-input"
              style={{ width: 170 }}
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="pending">pending</option>
              <option value="confirmed">confirmed</option>
              <option value="shipped">shipped</option>
              <option value="delivered">delivered</option>
              <option value="cancelled">cancelled</option>
            </select>
          </div>
          {filteredOrders.length === 0 ? (
            <p className="empty-state">No orders match this filter.</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Shipping Address</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <strong>#{order.id}</strong>
                      <div className="cart-item-meta">{order.created_at}</div>
                    </td>
                    <td>
                      <strong>{order.customer_name}</strong>
                      <div className="cart-item-meta">
                        {order.customer_email}
                      </div>
                    </td>
                    <td>{order.shipping_address}</td>
                    <td>
                      {order.items.map((i) => (
                        <div key={i.id}>
                          {i.quantity}× {i.product_name} (
                          {formatPrice(i.price_cents)})
                        </div>
                      ))}
                    </td>
                    <td>{formatPrice(order.total_cents)}</td>
                    <td>
                      <select
                        className="inline-input"
                        disabled={
                          updatingOrderId === order.id ||
                          order.status === "cancelled"
                        }
                        value={order.status}
                        onChange={(e) =>
                          void handleOrderStatusChange(order.id, e.target.value)
                        }
                      >
                        <option value="pending">pending</option>
                        <option value="confirmed">confirmed</option>
                        <option value="shipped">shipped</option>
                        <option value="delivered">delivered</option>
                        <option value="cancelled">cancelled</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {activeTab === "customers" && (
        <section className="panel table-wrap">
          <div className="panel-header">
            <h2>Registered Accounts</h2>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Orders</th>
                <th>Lifetime Spend</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {overview.customers.map((customer) => (
                <tr key={customer.id}>
                  <td>#{customer.id}</td>
                  <td>
                    <strong>{customer.name}</strong>
                  </td>
                  <td>{customer.email}</td>
                  <td>
                    <span className="category-tag">{customer.role}</span>
                  </td>
                  <td>{customer.order_count}</td>
                  <td>{formatPrice(customer.total_spent_cents)}</td>
                  <td className="cart-item-meta">{customer.created_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
