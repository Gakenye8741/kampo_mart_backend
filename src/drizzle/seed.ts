// src/drizzle/seed-admin.ts
import "dotenv/config";
import crypto from "crypto";
import db from "./db";
import { users } from "./schema";
import { eq } from "drizzle-orm";

const hashPassword = (password: string): string => {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
};

async function main() {
  const fullName = process.env.SEED_ADMIN_NAME ?? "System Admin";
  const phone = process.env.SEED_ADMIN_PHONE ?? "0700000000";
  const email = process.env.SEED_ADMIN_EMAIL ?? "admin@kampomarket.test";
  const password = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe123!";

  const existing = await db.query.users.findFirst({
    where: eq(users.phone, phone),
  });
  if (existing) {
    console.log("[seed-admin] Admin already exists:", existing.email);
    process.exit(0);
  }

  const [admin] = await db
    .insert(users)
    .values({
      fullName,
      phone,
      email,
      role: "admin",
      passwordHash: hashPassword(password),
      isPhoneVerified: true,
      isEmailVerified: true, // trusted seed account
      isActive: true,
    })
    .returning();

  console.log("[seed-admin] Created admin:", {
    id: admin.id,
    email: admin.email,
    phone: admin.phone,
  });
  process.exit(0);
}

main().catch((err) => {
  console.error("[seed-admin] FAILED:", err);
  process.exit(1);
});