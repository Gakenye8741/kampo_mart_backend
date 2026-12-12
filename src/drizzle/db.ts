// src/drizzle/db.ts
import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

/* =========================================================
   CONNECTION STRINGS
   =========================================================
   If DATABASE_URL (pooled) is not set, both pools fall back
   to DIRECT_DATABASE_URL. This is fine for dev / single-server
   deployments — you just don't get PgBouncer pooling.
   ========================================================= */

const directUrl = process.env.DIRECT_DATABASE_URL;
if (!directUrl) {
  throw new Error("DIRECT_DATABASE_URL is not set. Add it to your .env.");
}

const pooledUrl = process.env.DATABASE_URL ?? directUrl;

/* =========================================================
   POOLS
   ========================================================= */

// Runtime pool. Uses pooled URL if provided, else the direct URL.
export const pool = new Pool({
  connectionString: pooledUrl,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000, // absorb Neon cold starts
});

// Transaction pool. Always the direct URL (required for FOR UPDATE).
export const directPool = new Pool({
  connectionString: directUrl,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on("error", (err) =>
  console.error("[db] Unexpected idle client error (pooled):", err)
);
directPool.on("error", (err) =>
  console.error("[db] Unexpected idle client error (direct):", err)
);

/* =========================================================
   DRIZZLE INSTANCES
   ========================================================= */

// Default export = pooled (or direct if no pooled URL). Use for normal queries.
const db = drizzle(pool, { schema, logger: true });

// Named export = direct. Use ONLY for transactions needing FOR UPDATE.
export const dbDirect = drizzle(directPool, { schema, logger: true });

export default db;