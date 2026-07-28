import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { allowlist } from "@/lib/db/schema";
import { isDatabaseConfigured } from "@/lib/env";

export type AllowlistLookup = {
  id: string;
  email: string;
  role: "secretary" | "division_head";
  displayName: string | null;
  isActive: boolean;
};

/** DB-backed allowlist lookup for Auth.js callbacks (Edge-safe when DB unset). */
export const findActiveAllowlistByEmail = async (
  email: string,
): Promise<AllowlistLookup | null> => {
  if (!isDatabaseConfigured()) return null;
  const db = getDb();
  if (!db) return null;

  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;

  const rows = await db
    .select()
    .from(allowlist)
    .where(eq(allowlist.email, normalized))
    .limit(1);
  const row = rows[0];
  if (!row || !row.isActive) return null;
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    displayName: row.displayName,
    isActive: row.isActive,
  };
};

/** Ensure a bootstrap secretary email exists and is active on the allowlist. */
export const ensureSecretaryAllowlist = async (
  email: string,
): Promise<AllowlistLookup | null> => {
  if (!isDatabaseConfigured()) return null;
  const db = getDb();
  if (!db) return null;

  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;

  const existing = await db
    .select()
    .from(allowlist)
    .where(eq(allowlist.email, normalized))
    .limit(1);
  const row = existing[0];

  if (row) {
    const [updated] = await db
      .update(allowlist)
      .set({
        role: "secretary",
        isActive: true,
        updatedAt: new Date(),
      })
      .where(eq(allowlist.id, row.id))
      .returning();
    const out = updated ?? row;
    return {
      id: out.id,
      email: out.email,
      role: out.role,
      displayName: out.displayName,
      isActive: out.isActive,
    };
  }

  const [created] = await db
    .insert(allowlist)
    .values({
      email: normalized,
      role: "secretary",
      isActive: true,
    })
    .returning();

  if (!created) return null;
  return {
    id: created.id,
    email: created.email,
    role: created.role,
    displayName: created.displayName,
    isActive: created.isActive,
  };
};

export const syncAllowlistDisplayName = async (
  email: string,
  displayName: string | null | undefined,
): Promise<void> => {
  if (!isDatabaseConfigured()) return;
  const db = getDb();
  if (!db) return;
  const normalized = email.trim().toLowerCase();
  const name = displayName?.trim() || null;
  if (!normalized || !name) return;
  await db
    .update(allowlist)
    .set({ displayName: name, updatedAt: new Date() })
    .where(eq(allowlist.email, normalized));
};
