// src/drizzle/db.ts
import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const connectionString = process.env.DIRECT_DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

// Warn if the runtime URL is NOT pooled (should contain "-pooler" for Neon app traffic)
if (!connectionString.includes("-pooler")) {
  console.warn(
    "[db] DATABASE_URL does not appear to be a pooled Neon connection. " +
      "For application runtime, use the pooled URL (hostname with '-pooler')."
  );
}

// Pool handles concurrency and reconnects. SSL is controlled entirely by
// the `sslmode` parameter in the connection string (Neon requires TLS).
export const pool = new Pool({
  connectionString,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000, // absorb Neon cold starts
});

pool.on("error", (err) => {
  console.error("[db] Unexpected idle client error:", err);
});

const db = drizzle(pool, { schema, logger: true });

export default db;