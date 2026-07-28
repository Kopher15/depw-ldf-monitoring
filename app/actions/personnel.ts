"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { requireDb } from "@/lib/db";
import { personnel } from "@/lib/db/schema";
import type { SeedPersonnel } from "@/lib/data/types";
import { isAuthConfigured } from "@/lib/env";

export type PersonnelMutationResult =
  | { ok: true; person: SeedPersonnel }
  | { ok: false; error: string };

const requireEditor = async () => {
  if (!isAuthConfigured()) {
    return { ok: true as const, userId: "preview@local" };
  }
  const session = await auth();
  if (!session?.user || session.user.role !== "secretary") {
    return { ok: false as const, error: "Not authorized to edit personnel." };
  }
  return { ok: true as const };
};

export const savePersonnelAction = async (
  input: SeedPersonnel,
): Promise<PersonnelMutationResult> => {
  try {
    const gate = await requireEditor();
    if (!gate.ok) return gate;

    const db = requireDb();
    const displayName = input.displayName.trim();
    if (!displayName) {
      return { ok: false, error: "Display name is required." };
    }

    const existing = await db
      .select()
      .from(personnel)
      .where(eq(personnel.id, input.id))
      .limit(1);

    const values = {
      displayName,
      notes: input.notes?.trim() || null,
      isActive: input.isActive,
      updatedAt: new Date(),
    };

    if (existing[0]) {
      const [updated] = await db
        .update(personnel)
        .set(values)
        .where(eq(personnel.id, input.id))
        .returning();
      const row = updated ?? existing[0];
      revalidatePath("/personnel");
      revalidatePath("/tracking");
      revalidatePath("/dashboard");
      return {
        ok: true,
        person: {
          id: row.id,
          displayName: row.displayName,
          notes: row.notes,
          isActive: row.isActive,
        },
      };
    }

    const [created] = await db
      .insert(personnel)
      .values({
        id: input.id,
        ...values,
      })
      .returning();

    if (!created) return { ok: false, error: "Failed to create personnel." };

    revalidatePath("/personnel");
    revalidatePath("/tracking");
    revalidatePath("/dashboard");
    return {
      ok: true,
      person: {
        id: created.id,
        displayName: created.displayName,
        notes: created.notes,
        isActive: created.isActive,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Save failed.",
    };
  }
};

export const deactivatePersonnelAction = async (
  id: string,
): Promise<PersonnelMutationResult> => {
  try {
    const gate = await requireEditor();
    if (!gate.ok) return gate;
    const db = requireDb();
    const [updated] = await db
      .update(personnel)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(personnel.id, id))
      .returning();
    if (!updated) return { ok: false, error: "Personnel not found." };
    revalidatePath("/personnel");
    revalidatePath("/tracking");
    revalidatePath("/dashboard");
    return {
      ok: true,
      person: {
        id: updated.id,
        displayName: updated.displayName,
        notes: updated.notes,
        isActive: updated.isActive,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Deactivate failed.",
    };
  }
};
