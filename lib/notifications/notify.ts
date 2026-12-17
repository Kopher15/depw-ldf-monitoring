import { eq } from "drizzle-orm";
import { after } from "next/server";
import { getDb } from "@/lib/db";
import { notifications } from "@/lib/db/schema";
import { getActiveSupervisorEmails } from "@/lib/data/allowlist";
import {
  escapeHtml,
  getAppUrl,
  sendEmail,
} from "@/lib/notifications/email";

export type NotifyInput = {
  projectId: string;
  publicId: string;
  projectName: string;
  event: "created" | "status_changed";
  /** One sentence: what changed. */
  detail: string;
  needsAssignment: boolean;
  phase: "planning" | "procurement";
  actorEmail: string | null;
};

export const projectLink = (
  publicId: string,
  phase: NotifyInput["phase"],
  assign = false,
): string => {
  const path = phase === "procurement" ? "/procurement" : "/tracking";
  const query = `project=${encodeURIComponent(publicId)}${assign ? "&assign=1" : ""}`;
  return `${path}?${query}`;
};

const ASSIGN_LINE =
  "No estimator is assigned yet. Assign one from the personnel directory.";

/**
 * Saves one in-app alert per active supervisor (except the actor), then emails
 * them after the response. A failed or unconfigured email never drops the alert.
 */
export const notifySupervisors = async (input: NotifyInput): Promise<void> => {
  const db = getDb();
  if (!db) return;

  const actor = input.actorEmail?.trim().toLowerCase() ?? null;
  const recipients = (await getActiveSupervisorEmails()).filter(
    (email) => email !== actor,
  );
  if (recipients.length === 0) return;

  const title =
    input.event === "created"
      ? `New project ${input.publicId}`
      : `${input.publicId} status changed`;
  const body = input.needsAssignment
    ? `${input.detail} ${ASSIGN_LINE}`
    : input.detail;

  const rows = await db
    .insert(notifications)
    .values(
      recipients.map((recipientEmail) => ({
        recipientEmail,
        projectId: input.projectId,
        eventType: input.event,
        title,
        body,
        needsAssignment: input.needsAssignment,
      })),
    )
    .returning({ id: notifications.id, recipientEmail: notifications.recipientEmail });

  after(async () => {
    const base = getAppUrl();
    const href = base
      ? `${base}${projectLink(input.publicId, input.phase, input.needsAssignment)}`
      : null;
    const subject = `[LDF Monitoring] ${title}`;
    const text = [
      `${input.publicId} — ${input.projectName}`,
      input.detail,
      input.needsAssignment ? ASSIGN_LINE : null,
      href ? `Open: ${href}` : null,
    ]
      .filter(Boolean)
      .join("\n\n");
    const html = [
      `<p><strong>${escapeHtml(input.publicId)}</strong> — ${escapeHtml(input.projectName)}</p>`,
      `<p>${escapeHtml(input.detail)}</p>`,
      input.needsAssignment ? `<p><strong>${escapeHtml(ASSIGN_LINE)}</strong></p>` : "",
      href
        ? `<p><a href="${escapeHtml(href)}">${input.needsAssignment ? "Assign personnel" : "Open project"}</a></p>`
        : "",
    ].join("");

    for (const row of rows) {
      const result = await sendEmail({ to: row.recipientEmail, subject, text, html });
      try {
        await db
          .update(notifications)
          .set(
            result.ok
              ? { emailSentAt: new Date(), emailError: null }
              : { emailError: result.error },
          )
          .where(eq(notifications.id, row.id));
      } catch (err) {
        console.error("Failed to record email result", err);
      }
    }
  });
};
