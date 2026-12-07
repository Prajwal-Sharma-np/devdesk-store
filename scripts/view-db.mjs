import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const dbPath = path.join(process.cwd(), "data", "store.db");

if (!fs.existsSync(dbPath)) {
  console.log("Database file not found yet at:", dbPath);
  console.log("Start the app with `npm run dev` and open http://localhost:3000 first.");
  process.exit(0);
}

const db = new DatabaseSync(dbPath);

console.log("=== SQLite Database:", dbPath, "===\n");

for (const table of ["users", "products", "cart_items", "orders", "order_items", "sessions"]) {
  const query =
    table === "users"
      ? "SELECT id, name, email, role, created_at FROM users ORDER BY id ASC"
      : table === "sessions"
        ? "SELECT substr(token, 1, 10) || '...' AS token_preview, user_id, expires_at, created_at FROM sessions"
        : `SELECT * FROM ${table}`;

  const rows = db.prepare(query).all();
  console.log(`--- ${table} (${rows.length} rows) ---`);
  if (rows.length > 0) {
    console.table(rows);
  } else {
    console.log("(empty)\n");
  }
}
