"use client";

import Link from "next/link";
import { useState } from "react";
import AuthModal from "@/components/AuthModal";
import type {
  CartItemRow,
  OrderWithItems,
  Product,
  PublicUser,
} from "@/lib/db";
import { formatPrice } from "@/lib/format";
import type { ProductSort } from "@/lib/store-service";

interface StorefrontClientProps {
  initialUser: PublicUser | null;
  initialProducts: Product[];
  categories: string[];
  initialCart: { items: CartItemRow[]; total_cents: number };
  initialOrders: OrderWithItems[];
}

export default function StorefrontClient({
  initialUser,
  initialProducts,
  categories: initialCategories,
  initialCart,
  initialOrders,
}: StorefrontClientProps) {
  const [user, setUser] = useState<PublicUser | null>(initialUser);
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [categories, setCategories] = useState<string[]>(initialCategories);
  const [cart, setCart] = useState(initialCart);
  const [orders, setOrders] = useState<OrderWithItems[]>(initialOrders);

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [sort, setSort] = useState<ProductSort>("featured");

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [detailQty, setDetailQty] = useState(1);

  const [customerName, setCustomerName] = useState(initialUser?.name ?? "");
  const [customerEmail, setCustomerEmail] = useState(initialUser?.email ?? "");
  const [shippingAddress, setShippingAddress] = useState("");

  const [authModalMode, setAuthModalMode] = useState<
    "login" | "register" | null
  >(null);
  const [pendingCartAction, setPendingCartAction] = useState<{
    productId: number;
    quantity: number;
  } | null>(null);

  const [busyId, setBusyId] = useState<number | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<number | null>(
    null
  );
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function fetchProducts(
    nextSearch: string,
    nextCategory: string,
    nextSort: ProductSort = sort
  ) {
    try {
      const params = new URLSearchParams();
      if (nextSearch.trim()) params.set("search", nextSearch.trim());
      if (nextCategory !== "All") params.set("category", nextCategory);
      if (nextSort !== "featured") params.set("sort", nextSort);

      const qs = params.toString();
      const url = qs ? `/api/products?${qs}` : "/api/products";

      const res = await fetch(url);
      const data = await res.json();

      if (!res.ok) {
        setBanner({
          type: "error",
          text: data.error ?? "Failed to load products.",
        });
        return;
      }

      setProducts(data.products);
      if (Array.isArray(data.categories)) {
        setCategories(data.categories);
      }
    } catch {
      setBanner({
        type: "error",
        text: "Unable to load products. Please check your connection.",
      });
    }
  }

  async function refreshUserSessionData() {
    try {
      const [cartRes, ordersRes] = await Promise.all([
        fetch("/api/cart"),
        fetch("/api/orders"),
      ]);

      if (cartRes.ok) {
        const cartData = await cartRes.json();
        setCart(cartData);
      }

      if (ordersRes.ok) {
        const ordersData = await ordersRes.json();
        setOrders(ordersData.orders ?? []);
      }
    } catch {
      setBanner({
        type: "error",
        text: "Signed in, but failed to load your cart and orders.",
      });
    }
  }

  async function handleAuthSuccess(loggedInUser: PublicUser) {
    setUser(loggedInUser);
    setCustomerName(loggedInUser.name);
    setCustomerEmail(loggedInUser.email);
    setAuthModalMode(null);
    setBanner({
      type: "success",
      text: `Welcome back, ${loggedInUser.name}!`,
    });

    if (pendingCartAction !== null) {
      const action = pendingCartAction;
      setPendingCartAction(null);
      await handleAddToCart(action.productId, action.quantity, true);
    }

    await refreshUserSessionData();
  }

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Clear local session state even if request fails
    }
    setUser(null);
    setCart({ items: [], total_cents: 0 });
    setOrders([]);
    setCustomerName("");
    setCustomerEmail("");
    setShippingAddress("");
    setBanner({ type: "success", text: "You have signed out." });
  }

  async function handleAddToCart(
    productId: number,
    quantity = 1,
    bypassUserCheck = false
  ) {
    if (!user && !bypassUserCheck) {
      setPendingCartAction({ productId, quantity });
      setAuthModalMode("login");
      setBanner({
        type: "error",
        text: "Please sign in or create an account to add items to your cart.",
      });
      return;
    }

    setBusyId(productId);
    setBanner(null);

    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, quantity }),
      });
      const data = await res.json();

      if (res.status === 401) {
        setPendingCartAction({ productId, quantity });
        setAuthModalMode("login");
        return;
      }

      if (!res.ok) {
        setBanner({ type: "error", text: data.error ?? "Could not add item." });
        return;
      }

      setCart(data);
      setSelectedProduct(null);
    } catch {
      setBanner({
        type: "error",
        text: "Network error while adding item to cart.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleUpdateQuantity(cartItemId: number, quantity: number) {
    setBusyId(cartItemId);
    setBanner(null);

    try {
      const res = await fetch(`/api/cart/${cartItemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity }),
      });
      const data = await res.json();

      if (!res.ok) {
        setBanner({
          type: "error",
          text: data.error ?? "Could not update cart.",
        });
        return;
      }

      setCart(data);
    } catch {
      setBanner({
        type: "error",
        text: "Network error while updating cart.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemoveItem(cartItemId: number) {
    setBusyId(cartItemId);
    setBanner(null);

    try {
      const res = await fetch(`/api/cart/${cartItemId}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (!res.ok) {
        setBanner({
          type: "error",
          text: data.error ?? "Could not remove item.",
        });
        return;
      }

      setCart(data);
    } catch {
      setBanner({
        type: "error",
        text: "Network error while removing item.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCheckout(event: React.FormEvent) {
    event.preventDefault();
    if (!user) {
      setAuthModalMode("login");
      return;
    }

    setIsCheckingOut(true);
    setBanner(null);

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerEmail,
          shippingAddress,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setBanner({ type: "error", text: data.error ?? "Checkout failed." });
        return;
      }

      setOrders((prev) => [data.order, ...prev]);
      setCart({ items: [], total_cents: 0 });
      setShippingAddress("");
      setBanner({
        type: "success",
        text: `Order #${data.order.id} confirmed! Thank you for your purchase.`,
      });

      await fetchProducts(search, selectedCategory, sort);
    } catch {
      setBanner({
        type: "error",
        text: "Network error during checkout. Please try again.",
      });
    } finally {
      setIsCheckingOut(false);
    }
  }

  async function handleCancelOrder(orderId: number) {
    setCancellingOrderId(orderId);
    setBanner(null);

    try {
      const res = await fetch(`/api/orders/${orderId}`, { method: "PATCH" });
      const data = await res.json();

      if (!res.ok) {
        setBanner({
          type: "error",
          text: data.error ?? "Could not cancel order.",
        });
        return;
      }

      setOrders((prev) =>
        prev.map((order) => (order.id === orderId ? data.order : order))
      );
      setBanner({
        type: "success",
        text: `Order #${orderId} has been cancelled and items returned to stock.`,
      });

      await fetchProducts(search, selectedCategory, sort);
    } catch {
      setBanner({
        type: "error",
        text: "Network error while cancelling order.",
      });
    } finally {
      setCancellingOrderId(null);
    }
  }

  const totalItemsInCart = cart.items.reduce(
    (sum, item) => sum + item.quantity,
    0
  );
  const hasUnavailableCartItems = cart.items.some(
    (item) => item.active !== 1 || item.quantity > item.stock
  );

  return (
    <div className="page-shell">
      <header className="topbar">
        <div className="brand">
          <h1>DevDesk Store</h1>
          <p>Curated desk gear, hardware, and everyday developer tools</p>
        </div>

        <div className="topbar-actions">
          {user ? (
            <>
              <span className="pill">
                Signed in as <strong>{user.name}</strong>
              </span>
              {user.role === "admin" && (
                <Link href="/admin" className="btn-soft">
                  Store Admin
                </Link>
              )}
              <button
                type="button"
                className="btn-outline"
                onClick={handleLogout}
              >
                Sign Out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn-outline"
                onClick={() => setAuthModalMode("login")}
              >
                Sign In
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setAuthModalMode("register")}
              >
                Create Account
              </button>
            </>
          )}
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

      <div className="main-grid">
        {/* LEFT COLUMN: PRODUCT CATALOG */}
        <section>
          <div className="controls-bar">
            <input
              type="search"
              className="search-input"
              placeholder="Search hardware, accessories, stationery..."
              value={search}
              onChange={(e) => {
                const nextSearch = e.target.value;
                setSearch(nextSearch);
                void fetchProducts(nextSearch, selectedCategory, sort);
              }}
            />
            <select
              aria-label="Sort products"
              className="sort-select"
              value={sort}
              onChange={(e) => {
                const nextSort = e.target.value as ProductSort;
                setSort(nextSort);
                void fetchProducts(search, selectedCategory, nextSort);
              }}
            >
              <option value="featured">Sort: Featured</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="name_asc">Name: A to Z</option>
            </select>
          </div>

          <div className="controls-bar">
            <div className="category-row">
              {["All", ...categories].map((category) => (
                <button
                  key={category}
                  type="button"
                  className={`cat-btn ${
                    selectedCategory === category ? "active" : ""
                  }`}
                  onClick={() => {
                    setSelectedCategory(category);
                    void fetchProducts(search, category, sort);
                  }}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>

          {products.length === 0 ? (
            <div className="panel empty-state">
              No items matched your search.
            </div>
          ) : (
            <div className="product-grid">
              {products.map((product) => (
                <article key={product.id} className="product-card">
                  <div>
                    <div className="product-top">
                      <button
                        type="button"
                        className="product-badge product-badge-btn"
                        aria-label={`View details for ${product.name}`}
                        onClick={() => {
                          setSelectedProduct(product);
                          setDetailQty(1);
                        }}
                      >
                        {product.badge}
                      </button>
                      <span className="category-tag">{product.category}</span>
                    </div>
                    <h2 className="product-title">
                      <button
                        type="button"
                        className="product-title-btn"
                        onClick={() => {
                          setSelectedProduct(product);
                          setDetailQty(1);
                        }}
                      >
                        {product.name}
                      </button>
                    </h2>
                    <p className="product-desc">{product.description}</p>
                  </div>

                  <div className="product-footer">
                    <div>
                      <span className="price">
                        {formatPrice(product.price_cents)}
                      </span>
                      <span
                        className={`stock ${product.stock <= 3 ? "low" : ""}`}
                      >
                        {product.stock === 0
                          ? "Out of stock"
                          : `${product.stock} in stock`}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="btn-primary"
                      disabled={product.stock === 0 || busyId === product.id}
                      onClick={() => void handleAddToCart(product.id, 1)}
                    >
                      {product.stock === 0 ? "Sold Out" : "Add to Cart"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: CART, CHECKOUT & USER ORDERS */}
        <aside className="sidebar-stack">
          <section className="panel">
            <div className="panel-header">
              <h2>Shopping Cart</h2>
              <span className="count-pill">
                {totalItemsInCart} {totalItemsInCart === 1 ? "item" : "items"}
              </span>
            </div>

            {!user ? (
              <div className="empty-state">
                <p>Sign in or create an account to save your cart and checkout.</p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setAuthModalMode("login")}
                >
                  Sign In / Register
                </button>
              </div>
            ) : cart.items.length === 0 ? (
              <p className="empty-state">
                Your cart is empty. Browse items on the left to get started.
              </p>
            ) : (
              <>
                <div className="cart-list">
                  {cart.items.map((item) => {
                    const unavailable =
                      item.active !== 1 || item.quantity > item.stock;
                    return (
                      <div key={item.id} className="cart-item">
                        <div>
                          <div className="cart-item-name">
                            {item.badge} {item.name}
                          </div>
                          <div className="cart-item-meta">
                            {formatPrice(item.price_cents)} each
                            {item.active !== 1 && (
                              <span className="cart-warn"> · Unavailable</span>
                            )}
                            {item.active === 1 && item.quantity > item.stock && (
                              <span className="cart-warn">
                                {" "}
                                · Only {item.stock} left
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="qty-controls">
                          <button
                            type="button"
                            className="qty-btn"
                            aria-label={`Decrease quantity of ${item.name}`}
                            disabled={busyId === item.id}
                            onClick={() =>
                              void handleUpdateQuantity(
                                item.id,
                                item.quantity - 1
                              )
                            }
                          >
                            -
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            className="qty-btn"
                            aria-label={`Increase quantity of ${item.name}`}
                            disabled={
                              busyId === item.id ||
                              unavailable ||
                              item.quantity >= item.stock
                            }
                            onClick={() =>
                              void handleUpdateQuantity(
                                item.id,
                                item.quantity + 1
                              )
                            }
                          >
                            +
                          </button>
                          <button
                            type="button"
                            className="remove-btn"
                            disabled={busyId === item.id}
                            onClick={() => void handleRemoveItem(item.id)}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="cart-total-row">
                  <span>Subtotal</span>
                  <span>{formatPrice(cart.total_cents)}</span>
                </div>

                {hasUnavailableCartItems && (
                  <p className="cart-item-meta cart-warn" style={{ marginBottom: 10 }}>
                    Remove or adjust unavailable items before placing your order.
                  </p>
                )}

                <form className="form-stack" onSubmit={handleCheckout}>
                  <input
                    type="text"
                    placeholder="Recipient name"
                    required
                    minLength={2}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                  <input
                    type="email"
                    placeholder="Email for order confirmation"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                  />
                  <textarea
                    rows={2}
                    placeholder="Shipping address (street, city, postal code)"
                    required
                    minLength={5}
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={isCheckingOut || hasUnavailableCartItems}
                  >
                    {isCheckingOut ? "Placing Order..." : "Place Order"}
                  </button>
                </form>
              </>
            )}
          </section>

          <section className="panel">
            <div className="panel-header">
              <h2>Your Orders</h2>
              <span className="count-pill">{orders.length}</span>
            </div>

            {!user ? (
              <p className="empty-state">
                Sign in to track your orders and delivery status.
              </p>
            ) : orders.length === 0 ? (
              <p className="empty-state">
                No orders yet. Your completed orders will appear here.
              </p>
            ) : (
              <div className="orders-list">
                {orders.map((order) => {
                  const canCancel =
                    order.status === "pending" || order.status === "confirmed";
                  return (
                    <div key={order.id} className="order-card">
                      <div className="order-top">
                        <span>Order #{order.id}</span>
                        <span>{formatPrice(order.total_cents)}</span>
                      </div>
                      <div className="order-top">
                        <span className={`status-badge status-${order.status}`}>
                          {order.status}
                        </span>
                        <span className="cart-item-meta">
                          {order.shipping_address}
                        </span>
                      </div>
                      <ul className="order-items">
                        {order.items.map((item) => (
                          <li key={item.id}>
                            {item.quantity}× {item.product_name} (
                            {formatPrice(item.price_cents)})
                          </li>
                        ))}
                      </ul>
                      {canCancel && (
                        <div className="order-actions">
                          <button
                            type="button"
                            className="btn-danger"
                            disabled={cancellingOrderId === order.id}
                            onClick={() => void handleCancelOrder(order.id)}
                          >
                            {cancellingOrderId === order.id
                              ? "Cancelling..."
                              : "Cancel Order"}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </aside>
      </div>

      {selectedProduct && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedProduct(null);
          }}
        >
          <div className="modal-card product-modal">
            <div className="panel-header">
              <span className="category-tag">{selectedProduct.category}</span>
              <button
                type="button"
                className="btn-outline"
                aria-label="Close product details"
                onClick={() => setSelectedProduct(null)}
              >
                ✕
              </button>
            </div>
            <div className="product-modal-hero">
              <div className="product-badge product-badge-lg" aria-hidden="true">
                {selectedProduct.badge}
              </div>
              <div>
                <h2 id="product-modal-title" className="product-modal-title">
                  {selectedProduct.name}
                </h2>
                <div className="price">
                  {formatPrice(selectedProduct.price_cents)}
                </div>
                <span
                  className={`stock ${selectedProduct.stock <= 3 ? "low" : ""}`}
                >
                  {selectedProduct.stock === 0
                    ? "Out of stock"
                    : `${selectedProduct.stock} available`}
                </span>
              </div>
            </div>
            <p className="product-modal-desc">{selectedProduct.description}</p>
            {selectedProduct.stock > 0 && (
              <div className="product-modal-actions">
                <div className="qty-controls">
                  <button
                    type="button"
                    className="qty-btn"
                    onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                  >
                    -
                  </button>
                  <span>{detailQty}</span>
                  <button
                    type="button"
                    className="qty-btn"
                    disabled={detailQty >= selectedProduct.stock}
                    onClick={() =>
                      setDetailQty((q) =>
                        Math.min(selectedProduct.stock, q + 1)
                      )
                    }
                  >
                    +
                  </button>
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busyId === selectedProduct.id}
                  onClick={() =>
                    void handleAddToCart(selectedProduct.id, detailQty)
                  }
                >
                  Add {detailQty} to Cart ·{" "}
                  {formatPrice(selectedProduct.price_cents * detailQty)}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {authModalMode && (
        <AuthModal
          initialMode={authModalMode}
          onClose={() => {
            setAuthModalMode(null);
            setPendingCartAction(null);
          }}
          onSuccess={handleAuthSuccess}
        />
      )}
    </div>
  );
}
