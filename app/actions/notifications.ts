"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { requireFeature } from "@/lib/auth/require-feature";
import { requireDb } from "@/lib/db";
import { notifications } from "@/lib/db/schema";
import { isAuthConfigured } from "@/lib/env";

const idsSchema = z.array(z.uuid()).max(100).optional();

export type MarkReadResult = { ok: true } | { ok: false; error: string };

/** Marks the given alerts (or all of the caller's unread alerts) as read. */
export const markNotificationsReadAction = async (
  ids?: string[],
): Promise<MarkReadResult> => {
  try {
    const gate = await requireFeature("notifications", "Supervisors only.");
    if (!gate.ok) return gate;
    const parsed = idsSchema.safeParse(ids);
    if (!parsed.success) return { ok: false, error: "Invalid alert ids." };

    const db = requireDb();
    const conditions = [isNull(notifications.readAt)];
    if (isAuthConfigured() && gate.email) {
      conditions.push(eq(notifications.recipientEmail, gate.email));
    }
    if (parsed.data?.length) {
      conditions.push(inArray(notifications.id, parsed.data));
    }
    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(...conditions));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not mark alerts read.",
    };
  }
};
