import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import db from "./db";
import { users } from "./schema";




const scrypt = promisify(scryptCallback);

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");

  const derivedKey = (await scrypt(
    password,
    salt,
    64
  )) as Buffer;

  return `${salt}:${derivedKey.toString("hex")}`;
}

async function seedAdmin() {
  const fullName = process.env.ADMIN_NAME;
  const email = process.env.ADMIN_EMAIL?.toLowerCase().trim();
  const phone = process.env.ADMIN_PHONE;
  const password = process.env.ADMIN_PASSWORD;

  if (!fullName || !email || !phone || !password) {
    throw new Error(
      "Missing ADMIN_NAME, ADMIN_EMAIL, ADMIN_PHONE or ADMIN_PASSWORD in .env"
    );
  }

  if (password.length < 8) {
    throw new Error("Admin password must be at least 8 characters.");
  }

  // Check whether this email already exists.
  const [existingUser] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existingUser) {
    // Promote the existing account without replacing its password.
    await db
      .update(users)
      .set({
        role: "admin",
        isActive: true,
        deletedAt: null,
      })
      .where(eq(users.id, existingUser.id));

    console.log(`Existing account promoted to admin: ${email}`);
    return;
  }

  const passwordHash = await hashPassword(password);

  await db.insert(users).values({
    fullName,
    email,
    phone,
    passwordHash,
    role: "admin",
    campusId: null,
    isPhoneVerified: false,
    isEmailVerified: false,
    isActive: true,
  });

  console.log(`Admin account created successfully: ${email}`);
}

seedAdmin()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Admin seed failed:", error);
    process.exit(1);
  });