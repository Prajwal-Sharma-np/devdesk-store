import { hashPassword, verifyPassword } from "./auth";
import {
  getDb,
  type CartItemRow,
  type OrderItemRow,
  type OrderWithItems,
  type Product,
  type PublicUser,
} from "./db";

export class StoreError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// Node's built-in SQLite returns null-prototype row objects; spread into
// plain objects so React Server Components can serialize props cleanly.
function toPlainRows<T extends object>(rows: T[]): T[] {
  return rows.map((row) => ({ ...row }));
}

function toPlainRow<T extends object>(row: T): T {
  return { ...row };
}

export function registerUser(
  name: string,
  email: string,
  password: string
): PublicUser {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (cleanName.length < 2) {
    throw new StoreError("Name must be at least 2 characters.", 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new StoreError("Please enter a valid email address.", 400);
  }
  if (password.length < 6) {
    throw new StoreError("Password must be at least 6 characters.", 400);
  }

  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM users WHERE email = ?")
    .get(cleanEmail);

  if (existing) {
    throw new StoreError("An account with this email already exists.", 409);
  }

  const passwordHash = hashPassword(password);
  const result = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES (?, ?, ?, 'customer')`
    )
    .run(cleanName, cleanEmail, passwordHash);

  const created = db
    .prepare(
      "SELECT id, name, email, role, created_at FROM users WHERE id = ?"
    )
    .get(Number(result.lastInsertRowid)) as unknown as PublicUser;

  return toPlainRow(created);
}

export function loginUser(email: string, password: string): PublicUser {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new StoreError("Email and password are required.", 400);
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, name, email, password_hash, role, created_at
       FROM users
       WHERE email = ?`
    )
    .get(cleanEmail) as unknown as
    | (PublicUser & { password_hash: string })
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    throw new StoreError("Invalid email or password.", 401);
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    created_at: row.created_at,
  };
}

export type ProductSort = "featured" | "price_asc" | "price_desc" | "name_asc";

const PRODUCT_SORT_CLAUSES: Record<ProductSort, string> = {
  featured: "ORDER BY id ASC",
  price_asc: "ORDER BY price_cents ASC, id ASC",
  price_desc: "ORDER BY price_cents DESC, id ASC",
  name_asc: "ORDER BY LOWER(name) ASC, id ASC",
};

export function listProducts(
  search?: string,
  category?: string,
  includeInactive = false,
  sort: ProductSort = "featured"
): Product[] {
  const db = getDb();
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (!includeInactive) {
    conditions.push("active = 1");
  }

  if (search && search.trim()) {
    conditions.push("(LOWER(name) LIKE ? OR LOWER(description) LIKE ?)");
    const term = `%${search.trim().toLowerCase()}%`;
    params.push(term, term);
  }

  if (category && category !== "All") {
    conditions.push("category = ?");
    params.push(category);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const orderClause = PRODUCT_SORT_CLAUSES[sort] ?? PRODUCT_SORT_CLAUSES.featured;

  const rows = db
    .prepare(
      `SELECT id, name, description, price_cents, category, stock, badge, active
       FROM products
       ${whereClause}
       ${orderClause}`
    )
    .all(...params) as unknown as Product[];

  return toPlainRows(rows);
}

export function listCategories(): string[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT DISTINCT category FROM products WHERE active = 1 ORDER BY category ASC"
    )
    .all() as unknown as Array<{ category: string }>;

  return rows.map((row) => row.category);
}

export interface ProductInput {
  name: string;
  description: string;
  priceCents: number;
  category: string;
  stock: number;
  badge: string;
  active?: boolean;
}

export function createProduct(input: ProductInput): Product {
  const name = input.name.trim();
  const description = input.description.trim();
  const category = input.category.trim();
  const badge = input.badge.trim() || "📦";

  if (name.length < 2) {
    throw new StoreError("Product name must be at least 2 characters.", 400);
  }
  if (!description) {
    throw new StoreError("Product description is required.", 400);
  }
  if (!category) {
    throw new StoreError("Product category is required.", 400);
  }
  if (!Number.isInteger(input.priceCents) || input.priceCents < 0) {
    throw new StoreError("Price must be a valid non-negative amount.", 400);
  }
  if (!Number.isInteger(input.stock) || input.stock < 0) {
    throw new StoreError("Stock must be 0 or greater.", 400);
  }

  const db = getDb();
  const res = db
    .prepare(
      `INSERT INTO products (name, description, price_cents, category, stock, badge, active)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      name,
      description,
      input.priceCents,
      category,
      input.stock,
      badge,
      input.active === false ? 0 : 1
    );

  const created = db
    .prepare(
      "SELECT id, name, description, price_cents, category, stock, badge, active FROM products WHERE id = ?"
    )
    .get(Number(res.lastInsertRowid)) as unknown as Product;

  return toPlainRow(created);
}

export function updateProduct(
  productId: number,
  input: Partial<ProductInput>
): Product {
  if (!Number.isInteger(productId) || productId <= 0) {
    throw new StoreError("Invalid product id.", 400);
  }

  const db = getDb();
  const existing = db
    .prepare(
      "SELECT id, name, description, price_cents, category, stock, badge, active FROM products WHERE id = ?"
    )
    .get(productId) as unknown as Product | undefined;

  if (!existing) {
    throw new StoreError("Product not found.", 404);
  }

  const nextName = input.name !== undefined ? input.name.trim() : existing.name;
  const nextDescription =
    input.description !== undefined
      ? input.description.trim()
      : existing.description;
  const nextCategory =
    input.category !== undefined ? input.category.trim() : existing.category;
  const nextBadge =
    input.badge !== undefined ? input.badge.trim() || "📦" : existing.badge;
  const nextPrice =
    input.priceCents !== undefined ? input.priceCents : existing.price_cents;
  const nextStock = input.stock !== undefined ? input.stock : existing.stock;
  const nextActive =
    input.active !== undefined ? (input.active ? 1 : 0) : existing.active;

  if (nextName.length < 2) {
    throw new StoreError("Product name must be at least 2 characters.", 400);
  }
  if (!nextDescription || !nextCategory) {
    throw new StoreError("Description and category cannot be empty.", 400);
  }
  if (!Number.isInteger(nextPrice) || nextPrice < 0) {
    throw new StoreError("Price must be a valid non-negative integer in cents.", 400);
  }
  if (!Number.isInteger(nextStock) || nextStock < 0) {
    throw new StoreError("Stock must be 0 or greater.", 400);
  }

  db.prepare(
    `UPDATE products
     SET name = ?, description = ?, price_cents = ?, category = ?, stock = ?, badge = ?, active = ?
     WHERE id = ?`
  ).run(
    nextName,
    nextDescription,
    nextPrice,
    nextCategory,
    nextStock,
    nextBadge,
    nextActive,
    productId
  );

  const updated = db
    .prepare(
      "SELECT id, name, description, price_cents, category, stock, badge, active FROM products WHERE id = ?"
    )
    .get(productId) as unknown as Product;

  return toPlainRow(updated);
}

export function deleteProduct(productId: number): { mode: "deleted" | "archived" } {
  if (!Number.isInteger(productId) || productId <= 0) {
    throw new StoreError("Invalid product id.", 400);
  }

  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM products WHERE id = ?")
    .get(productId);
  if (!existing) {
    throw new StoreError("Product not found.", 404);
  }

  const usedInOrder = db
    .prepare("SELECT 1 FROM order_items WHERE product_id = ? LIMIT 1")
    .get(productId);

  if (usedInOrder) {
    // Keep historical order records valid by hiding the product instead of breaking foreign keys
    db.prepare("UPDATE products SET active = 0 WHERE id = ?").run(productId);
    db.prepare("DELETE FROM cart_items WHERE product_id = ?").run(productId);
    return { mode: "archived" };
  }

  db.prepare("DELETE FROM products WHERE id = ?").run(productId);
  return { mode: "deleted" };
}

export function getCart(userId: number): {
  items: CartItemRow[];
  total_cents: number;
} {
  const db = getDb();
  const rawItems = db
    .prepare(
      `SELECT
         c.id,
         c.user_id,
         c.product_id,
         c.quantity,
         p.name,
         p.price_cents,
         p.stock,
         p.badge,
         p.category,
         p.active
       FROM cart_items c
       JOIN products p ON p.id = c.product_id
       WHERE c.user_id = ?
       ORDER BY c.id ASC`
    )
    .all(userId) as unknown as CartItemRow[];

  const items = toPlainRows(rawItems);
  const total_cents = items.reduce(
    (sum, item) =>
      item.active === 1 ? sum + item.price_cents * item.quantity : sum,
    0
  );

  return { items, total_cents };
}

export function addToCart(
  userId: number,
  productId: number,
  quantity = 1
): void {
  if (!Number.isInteger(productId) || productId <= 0) {
    throw new StoreError("Invalid product id.", 400);
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new StoreError("Quantity must be a positive whole number.", 400);
  }

  const db = getDb();
  const product = db
    .prepare("SELECT id, name, stock, active FROM products WHERE id = ?")
    .get(productId) as unknown as
    | Pick<Product, "id" | "name" | "stock" | "active">
    | undefined;

  if (!product || product.active !== 1) {
    throw new StoreError("Product not found.", 404);
  }

  const existing = db
    .prepare(
      "SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ?"
    )
    .get(userId, productId) as unknown as
    | { id: number; quantity: number }
    | undefined;

  const nextQuantity = (existing?.quantity ?? 0) + quantity;
  if (nextQuantity > product.stock) {
    throw new StoreError(
      `Only ${product.stock} unit(s) of "${product.name}" available in stock.`,
      409
    );
  }

  if (existing) {
    db.prepare("UPDATE cart_items SET quantity = ? WHERE id = ?").run(
      nextQuantity,
      existing.id
    );
  } else {
    db.prepare(
      "INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)"
    ).run(userId, productId, quantity);
  }
}

export function updateCartItemQuantity(
  userId: number,
  cartItemId: number,
  quantity: number
): void {
  if (!Number.isInteger(cartItemId) || cartItemId <= 0) {
    throw new StoreError("Invalid cart item id.", 400);
  }
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new StoreError("Quantity must be 0 or greater.", 400);
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT c.id, p.name, p.stock, p.active
       FROM cart_items c
       JOIN products p ON p.id = c.product_id
       WHERE c.id = ? AND c.user_id = ?`
    )
    .get(cartItemId, userId) as unknown as
    | { id: number; name: string; stock: number; active: number }
    | undefined;

  if (!row) {
    throw new StoreError("Cart item not found.", 404);
  }

  if (quantity === 0) {
    db.prepare("DELETE FROM cart_items WHERE id = ? AND user_id = ?").run(
      cartItemId,
      userId
    );
    return;
  }

  if (row.active !== 1) {
    throw new StoreError(`"${row.name}" is currently unavailable.`, 409);
  }

  if (quantity > row.stock) {
    throw new StoreError(
      `Only ${row.stock} unit(s) of "${row.name}" available in stock.`,
      409
    );
  }

  db.prepare("UPDATE cart_items SET quantity = ? WHERE id = ? AND user_id = ?").run(
    quantity,
    cartItemId,
    userId
  );
}

export function removeCartItem(userId: number, cartItemId: number): void {
  if (!Number.isInteger(cartItemId) || cartItemId <= 0) {
    throw new StoreError("Invalid cart item id.", 400);
  }

  const db = getDb();
  const result = db
    .prepare("DELETE FROM cart_items WHERE id = ? AND user_id = ?")
    .run(cartItemId, userId);

  if (result.changes === 0) {
    throw new StoreError("Cart item not found.", 404);
  }
}

function hydrateOrders(orders: Omit<OrderWithItems, "items">[]): OrderWithItems[] {
  if (orders.length === 0) return [];

  const db = getDb();
  const orderIds = orders.map((o) => o.id);
  const placeholders = orderIds.map(() => "?").join(", ");

  const allItems = toPlainRows(
    db
      .prepare(
        `SELECT id, order_id, product_id, product_name, quantity, price_cents
         FROM order_items
         WHERE order_id IN (${placeholders})
         ORDER BY id ASC`
      )
      .all(...orderIds) as unknown as OrderItemRow[]
  );

  const itemsByOrder = new Map<number, OrderItemRow[]>();
  for (const item of allItems) {
    const bucket = itemsByOrder.get(item.order_id) ?? [];
    bucket.push(item);
    itemsByOrder.set(item.order_id, bucket);
  }

  return orders.map((order) => ({
    ...order,
    items: itemsByOrder.get(order.id) ?? [],
  }));
}

export function listUserOrders(userId: number): OrderWithItems[] {
  const db = getDb();
  const orders = db
    .prepare(
      `SELECT id, user_id, customer_name, customer_email, shipping_address, total_cents, status, created_at
       FROM orders
       WHERE user_id = ?
       ORDER BY id DESC`
    )
    .all(userId) as unknown as Omit<OrderWithItems, "items">[];

  return hydrateOrders(orders);
}

export function listAllOrders(): OrderWithItems[] {
  const db = getDb();
  const orders = db
    .prepare(
      `SELECT id, user_id, customer_name, customer_email, shipping_address, total_cents, status, created_at
       FROM orders
       ORDER BY id DESC`
    )
    .all() as unknown as Omit<OrderWithItems, "items">[];

  return hydrateOrders(orders);
}

const VALID_ORDER_STATUSES = new Set([
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
]);

function restoreOrderStock(db: ReturnType<typeof getDb>, orderId: number): void {
  const items = db
    .prepare("SELECT product_id, quantity FROM order_items WHERE order_id = ?")
    .all(orderId) as unknown as Array<{ product_id: number; quantity: number }>;

  const restock = db.prepare(
    "UPDATE products SET stock = stock + ? WHERE id = ?"
  );
  for (const item of items) {
    restock.run(item.quantity, item.product_id);
  }
}

export function updateOrderStatus(orderId: number, status: string): void {
  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new StoreError("Invalid order id.", 400);
  }
  if (!VALID_ORDER_STATUSES.has(status)) {
    throw new StoreError("Invalid order status.", 400);
  }

  const db = getDb();
  db.exec("BEGIN IMMEDIATE");

  try {
    const existing = db
      .prepare("SELECT id, status FROM orders WHERE id = ?")
      .get(orderId) as unknown as { id: number; status: string } | undefined;

    if (!existing) {
      throw new StoreError("Order not found.", 404);
    }

    if (existing.status === "cancelled" && status !== "cancelled") {
      throw new StoreError("Cancelled orders cannot be reopened.", 409);
    }

    if (existing.status !== "cancelled" && status === "cancelled") {
      restoreOrderStock(db, orderId);
    }

    db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(status, orderId);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

const CANCELLABLE_CUSTOMER_STATUSES = new Set(["pending", "confirmed"]);

export function cancelUserOrder(userId: number, orderId: number): OrderWithItems {
  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new StoreError("Invalid order id.", 400);
  }

  const db = getDb();
  db.exec("BEGIN IMMEDIATE");

  try {
    const existing = db
      .prepare("SELECT id, user_id, status FROM orders WHERE id = ? AND user_id = ?")
      .get(orderId, userId) as unknown as
      | { id: number; user_id: number; status: string }
      | undefined;

    if (!existing) {
      throw new StoreError("Order not found.", 404);
    }

    if (!CANCELLABLE_CUSTOMER_STATUSES.has(existing.status)) {
      throw new StoreError(
        `Orders with status "${existing.status}" can no longer be cancelled.`,
        409
      );
    }

    restoreOrderStock(db, orderId);
    db.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ?").run(orderId);
    db.exec("COMMIT");

    const updated = db
      .prepare(
        `SELECT id, user_id, customer_name, customer_email, shipping_address, total_cents, status, created_at
         FROM orders WHERE id = ?`
      )
      .get(orderId) as unknown as Omit<OrderWithItems, "items">;

    return hydrateOrders([toPlainRow(updated)])[0];
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function createOrderFromCart(
  userId: number,
  customerName: string,
  customerEmail: string,
  shippingAddress: string
): OrderWithItems {
  const name = customerName.trim();
  const email = customerEmail.trim().toLowerCase();
  const address = shippingAddress.trim();

  if (name.length < 2) {
    throw new StoreError("Please enter recipient name (at least 2 characters).", 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new StoreError("Please enter a valid email address.", 400);
  }
  if (address.length < 5) {
    throw new StoreError("Please enter a shipping address (at least 5 characters).", 400);
  }

  const db = getDb();
  db.exec("BEGIN IMMEDIATE");

  try {
    const cartRows = db
      .prepare(
        `SELECT
           c.product_id,
           c.quantity,
           p.name,
           p.price_cents,
           p.stock,
           p.active
         FROM cart_items c
         JOIN products p ON p.id = c.product_id
         WHERE c.user_id = ?`
      )
      .all(userId) as unknown as Array<{
      product_id: number;
      quantity: number;
      name: string;
      price_cents: number;
      stock: number;
      active: number;
    }>;

    if (cartRows.length === 0) {
      throw new StoreError("Your cart is empty.", 400);
    }

    for (const row of cartRows) {
      if (row.active !== 1) {
        throw new StoreError(`"${row.name}" is no longer available.`, 409);
      }
      if (row.quantity > row.stock) {
        throw new StoreError(
          `Not enough stock for "${row.name}" (requested ${row.quantity}, available ${row.stock}).`,
          409
        );
      }
    }

    const total_cents = cartRows.reduce(
      (sum, row) => sum + row.price_cents * row.quantity,
      0
    );

    const orderInsert = db
      .prepare(
        `INSERT INTO orders (user_id, customer_name, customer_email, shipping_address, total_cents, status)
         VALUES (?, ?, ?, ?, ?, 'confirmed')`
      )
      .run(userId, name, email, address, total_cents);

    const orderId = Number(orderInsert.lastInsertRowid);

    const insertOrderItem = db.prepare(
      `INSERT INTO order_items (order_id, product_id, product_name, quantity, price_cents)
       VALUES (?, ?, ?, ?, ?)`
    );
    const decrementStock = db.prepare(
      `UPDATE products SET stock = stock - ? WHERE id = ?`
    );

    for (const row of cartRows) {
      insertOrderItem.run(
        orderId,
        row.product_id,
        row.name,
        row.quantity,
        row.price_cents
      );
      decrementStock.run(row.quantity, row.product_id);
    }

    db.prepare("DELETE FROM cart_items WHERE user_id = ?").run(userId);
    db.exec("COMMIT");

    const createdOrder = db
      .prepare(
        `SELECT id, user_id, customer_name, customer_email, shipping_address, total_cents, status, created_at
         FROM orders WHERE id = ?`
      )
      .get(orderId) as unknown as Omit<OrderWithItems, "items">;

    const items = toPlainRows(
      db
        .prepare(
          `SELECT id, order_id, product_id, product_name, quantity, price_cents
           FROM order_items WHERE order_id = ? ORDER BY id ASC`
        )
        .all(orderId) as unknown as OrderItemRow[]
    );

    return { ...createdOrder, items };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export interface DatabaseSnapshot {
  dbFile: string;
  users: PublicUser[];
  products: Product[];
  cart_items: Array<{
    id: number;
    user_id: number;
    product_id: number;
    quantity: number;
  }>;
  orders: Array<{
    id: number;
    user_id: number;
    customer_name: string;
    customer_email: string;
    shipping_address: string;
    total_cents: number;
    status: string;
    created_at: string;
  }>;
  order_items: OrderItemRow[];
  active_sessions: number;
}

export function getDatabaseSnapshot(): DatabaseSnapshot {
  const db = getDb();

  const users = toPlainRows(
    db
      .prepare(
        "SELECT id, name, email, role, created_at FROM users ORDER BY id ASC"
      )
      .all() as unknown as PublicUser[]
  );
  const products = toPlainRows(
    db
      .prepare(
        "SELECT id, name, description, price_cents, category, stock, badge, active FROM products ORDER BY id ASC"
      )
      .all() as unknown as Product[]
  );
  const cart_items = toPlainRows(
    db
      .prepare("SELECT id, user_id, product_id, quantity FROM cart_items ORDER BY id ASC")
      .all() as unknown as DatabaseSnapshot["cart_items"]
  );
  const orders = toPlainRows(
    db
      .prepare(
        "SELECT id, user_id, customer_name, customer_email, shipping_address, total_cents, status, created_at FROM orders ORDER BY id DESC"
      )
      .all() as unknown as DatabaseSnapshot["orders"]
  );
  const order_items = toPlainRows(
    db
      .prepare(
        "SELECT id, order_id, product_id, product_name, quantity, price_cents FROM order_items ORDER BY id ASC"
      )
      .all() as unknown as OrderItemRow[]
  );
  const sessionRow = db
    .prepare("SELECT COUNT(*) AS count FROM sessions")
    .get() as { count: number };

  return {
    dbFile: "data/store.db",
    users,
    products,
    cart_items,
    orders,
    order_items,
    active_sessions: Number(sessionRow.count),
  };
}

export interface AdminCustomerSummary {
  id: number;
  name: string;
  email: string;
  role: string;
  created_at: string;
  order_count: number;
  total_spent_cents: number;
}

export interface AdminOverview {
  totalRevenueCents: number;
  totalOrders: number;
  pendingFulfillmentCount: number;
  activeProductsCount: number;
  totalProductsCount: number;
  outOfStockCount: number;
  lowStockProducts: Product[];
  customers: AdminCustomerSummary[];
}

export function getAdminOverview(): AdminOverview {
  const db = getDb();

  const orderStats = db
    .prepare(
      `SELECT
         COUNT(*) AS total_orders,
         COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_cents ELSE 0 END), 0) AS total_revenue_cents,
         COALESCE(SUM(CASE WHEN status IN ('pending', 'confirmed') THEN 1 ELSE 0 END), 0) AS pending_count
       FROM orders`
    )
    .get() as {
    total_orders: number;
    total_revenue_cents: number;
    pending_count: number;
  };

  const productStats = db
    .prepare(
      `SELECT
         COUNT(*) AS total_products,
         COALESCE(SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END), 0) AS active_products,
         COALESCE(SUM(CASE WHEN active = 1 AND stock = 0 THEN 1 ELSE 0 END), 0) AS out_of_stock
       FROM products`
    )
    .get() as {
    total_products: number;
    active_products: number;
    out_of_stock: number;
  };

  const lowStockProducts = toPlainRows(
    db
      .prepare(
        `SELECT id, name, description, price_cents, category, stock, badge, active
         FROM products
         WHERE active = 1 AND stock <= 5
         ORDER BY stock ASC, id ASC`
      )
      .all() as unknown as Product[]
  );

  const customers = toPlainRows(
    db
      .prepare(
        `SELECT
           u.id,
           u.name,
           u.email,
           u.role,
           u.created_at,
           COUNT(o.id) AS order_count,
           COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total_cents ELSE 0 END), 0) AS total_spent_cents
         FROM users u
         LEFT JOIN orders o ON o.user_id = u.id
         GROUP BY u.id
         ORDER BY total_spent_cents DESC, u.id ASC`
      )
      .all() as unknown as AdminCustomerSummary[]
  );

  return {
    totalRevenueCents: Number(orderStats.total_revenue_cents),
    totalOrders: Number(orderStats.total_orders),
    pendingFulfillmentCount: Number(orderStats.pending_count),
    activeProductsCount: Number(productStats.active_products),
    totalProductsCount: Number(productStats.total_products),
    outOfStockCount: Number(productStats.out_of_stock),
    lowStockProducts,
    customers,
  };
}
