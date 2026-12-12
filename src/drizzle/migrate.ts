// src/drizzle/migrate.ts
import "dotenv/config";
import path from "node:path";
import fs from "node:fs";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

const MIGRATIONS_FOLDER = path.join(__dirname, "migrations");
const JOURNAL_PATH = path.join(MIGRATIONS_FOLDER, "meta", "_journal.json");

// Key: migrations must use DIRECT connection (without -pooler)
const connectionString =
  process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL_UNPOOLED;

async function migration() {
  console.log("------Migration Started------");
  console.log(`Migrations folder: ${MIGRATIONS_FOLDER}`);

  if (!connectionString) {
    throw new Error(
      "Set DIRECT_DATABASE_URL or DATABASE_URL_UNPOOLED in your .env (direct connection, NOT pooled)"
    );
  }

  // Check: if the connection string contains -pooler, reject immediately
  if (connectionString.includes("-pooler")) {
    throw new Error(
      "You are using a pooled connection string. Migrations require a direct connection (hostname without '-pooler')."
    );
  }

  if (!fs.existsSync(JOURNAL_PATH)) {
    throw new Error(
      `Missing journal file at ${JOURNAL_PATH}. Run 'pnpm drizzle-kit generate' first.`
    );
  }

  const pool = new Pool({
    connectionString,
    connectionTimeoutMillis: 10000, // handle Neon cold start
    idleTimeoutMillis: 10000,
  });
  const db = drizzle(pool);

  try {
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    console.log("-------Migration Ended Successfully-------");
  } finally {
    await pool.end();
  }
}

migration()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Migration Failed:", err);
    process.exit(1);
  });