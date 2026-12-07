import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export type UserRole = "customer" | "admin";

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  created_at: string;
}

export interface Product {
  id: number;
  name: string;
  description: string;
  price_cents: number;
  category: string;
  stock: number;
  badge: string;
  active: number;
}

export interface CartItemRow {
  id: number;
  user_id: number;
  product_id: number;
  quantity: number;
  name: string;
  price_cents: number;
  stock: number;
  badge: string;
  category: string;
  active: number;
}

export interface OrderItemRow {
  id: number;
  order_id: number;
  product_id: number;
  product_name: string;
  quantity: number;
  price_cents: number;
}

export interface OrderWithItems {
  id: number;
  user_id: number;
  customer_name: string;
  customer_email: string;
  shipping_address: string;
  total_cents: number;
  status: string;
  created_at: string;
  items: OrderItemRow[];
}

const globalForDb = globalThis as unknown as {
  __fullStackStoreDb?: DatabaseSync;
};

function hashSeedPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
      category TEXT NOT NULL,
      stock INTEGER NOT NULL DEFAULT 10 CHECK (stock >= 0),
      badge TEXT NOT NULL DEFAULT '📦',
      active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      UNIQUE(user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
      status TEXT NOT NULL DEFAULT 'confirmed'
        CHECK (status IN ('pending', 'confirmed', 'shipped', 'delivered', 'cancelled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      price_cents INTEGER NOT NULL CHECK (price_cents >= 0)
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
    CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_products_active_category ON products(active, category);
  `);

  const adminExists = db
    .prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1")
    .get();

  if (!adminExists) {
    const adminName = (process.env.ADMIN_NAME ?? "Store Owner").trim() || "Store Owner";
    const adminEmail = (process.env.ADMIN_EMAIL ?? "admin@store.local")
      .trim()
      .toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD ?? "admin123";

    db.prepare(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES (?, ?, ?, 'admin')`
    ).run(adminName, adminEmail, hashSeedPassword(adminPassword));
  }

  const productCount = db
    .prepare("SELECT COUNT(*) AS count FROM products")
    .get() as { count: number };

  if (productCount.count === 0) {
    const insertProduct = db.prepare(`
      INSERT INTO products (name, description, price_cents, category, stock, badge, active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `);

    const starterProducts = [
      [
        "Mechanical Keycap Set",
        "PBT double-shot keycaps in warm retro colorway for 65% and TKL boards.",
        3499,
        "Hardware",
        12,
        "⌨️",
      ],
      [
        "USB-C Braided Cable",
        "2-meter 100W fast-charging cable with anodized aluminum connectors.",
        1499,
        "Accessories",
        25,
        "🔌",
      ],
      [
        "Dot-Grid Dev Notebook",
        "192 fountain-pen friendly pages for system diagrams and wireframes.",
        1250,
        "Stationery",
        30,
        "📓",
      ],
      [
        "Noise-Isolating Earbuds",
        "Balanced studio tuning with inline mic for deep focus coding sessions.",
        4900,
        "Audio",
        8,
        "🎧",
      ],
      [
        "Aluminum Laptop Stand",
        "Ergonomic ventilated riser that lifts your screen to eye level.",
        2999,
        "Hardware",
        15,
        "💻",
      ],
      [
        "Ceramic Desk Mug",
        "Matte stoneware 350ml mug built to keep coffee warm through debugging.",
        1800,
        "Desk",
        20,
        "☕",
      ],
      [
        "SQL & HTTP Cheat Sheet Poster",
        "High-contrast A3 reference print covering status codes and SQL joins.",
        1650,
        "Stationery",
        18,
        "🗺️",
      ],
      [
        "Desk Felt Mat",
        "Soft merino-blend mat (80x35cm) that quiets typing and frames your setup.",
        2400,
        "Desk",
        10,
        "🖱️",
      ],
    ] as const;

    for (const item of starterProducts) {
      insertProduct.run(...item);
    }
  }
}

export function getDb(): DatabaseSync {
  if (globalForDb.__fullStackStoreDb) {
    return globalForDb.__fullStackStoreDb;
  }

  const dataDir = path.join(process.cwd(), "data");
  fs.mkdirSync(dataDir, { recursive: true });

  const dbPath = path.join(dataDir, "store.db");
  const db = new DatabaseSync(dbPath);
  initializeSchema(db);

  globalForDb.__fullStackStoreDb = db;
  return db;
}
