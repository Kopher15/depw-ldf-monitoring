"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireFeature } from "@/lib/auth/require-feature";
import { requireDb } from "@/lib/db";
import {
  processSteps,
  procurementCompletions,
  projectStepCompletions,
  projects,
  statusHistory,
} from "@/lib/db/schema";
import { toNum } from "@/lib/data/project-row";
import { notifySupervisors } from "@/lib/notifications/notify";
import { HOLD_LABELS, type HoldReason } from "@/lib/process/holds";
import {
  canSkipPreProcurement,
  getProcurementStatusLabel,
  PROCUREMENT_STEPS,
  validateProcurementSequence,
  type ProcurementFlags,
} from "@/lib/process/procurement";
import { ABC_DONE_CODE } from "@/lib/process/steps";

export type EndorseResult =
  | { ok: true; endorsedToBacAt: string }
  | { ok: false; error: string };

export type ProcurementSaveResult = { ok: true } | { ok: false; error: string };

const revalidateProcurementPages = () => {
  revalidatePath("/dashboard");
  revalidatePath("/tracking");
  revalidatePath("/procurement");
};

const notifySafely = async (input: Parameters<typeof notifySupervisors>[0]) => {
  try {
    await notifySupervisors(input);
  } catch (err) {
    console.error("Supervisor notification failed", err);
  }
};

export const endorseToBacAction = async (
  projectId: string,
): Promise<EndorseResult> => {
  try {
    const gate = await requireFeature("endorse_bac", "Not authorized to endorse projects.");
    if (!gate.ok) return gate;
    if (!z.uuid().safeParse(projectId).success) {
      return { ok: false, error: "Invalid project." };
    }

    const db = requireDb();
    const [project] = await db
      .select()
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);
    if (!project) return { ok: false, error: "Project not found." };
    if (project.endorsedToBacAt) {
      return { ok: false, error: `${project.publicId} is already endorsed to BAC.` };
    }
    if (project.holdReason) {
      return { ok: false, error: "Clear the hold before endorsing to BAC." };
    }

    const [abcDone] = await db
      .select({ id: projectStepCompletions.id })
      .from(projectStepCompletions)
      .innerJoin(processSteps, eq(projectStepCompletions.stepId, processSteps.id))
      .where(
        and(
          eq(projectStepCompletions.projectId, projectId),
          eq(processSteps.code, ABC_DONE_CODE),
        ),
      )
      .limit(1);
    if (!abcDone) {
      return {
        ok: false,
        error: "Finish the planning checklist through ABC Done before endorsing.",
      };
    }

    const now = new Date();
    await db
      .update(projects)
      .set({ endorsedToBacAt: now, updatedAt: now })
      .where(eq(projects.id, projectId));
    await db.insert(statusHistory).values({
      projectId,
      eventType: "endorsed_bac",
      fromValue: "ABC Done /endorsed to Gilfer",
      toValue: "Endorsed to BAC",
      actorUserId: gate.userId,
    });

    await notifySafely({
      projectId,
      publicId: project.publicId,
      projectName: project.name,
      event: "status_changed",
      detail: "Endorsed to BAC. The project moved to the Procurement sheet.",
      needsAssignment: false,
      phase: "procurement",
      actorEmail: gate.email,
    });

    revalidateProcurementPages();
    return { ok: true, endorsedToBacAt: now.toISOString() };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Endorse failed." };
  }
};

const stepCodes = PROCUREMENT_STEPS.map((s) => s.code) as [string, ...string[]];
const holdCodes = Object.keys(HOLD_LABELS) as [HoldReason, ...HoldReason[]];

const procurementInput = z.object({
  projectId: z.uuid(),
  completions: z
    .array(
      z.object({
        stepCode: z.enum(stepCodes),
        completedAt: z.iso.datetime({ offset: true }),
      }),
    )
    .max(PROCUREMENT_STEPS.length),
  flags: z.object({
    preProcurementSkipped: z.boolean(),
    preBidExceptional: z.boolean(),
    postQualExceptional: z.boolean(),
    requiresHigherApproval: z.boolean(),
  }),
  holdReason: z.enum(holdCodes).nullable(),
});

export type ProcurementInput = z.infer<typeof procurementInput>;

const toMap = (rows: Array<{ stepCode: string; completedAt: string }>) =>
  Object.fromEntries(rows.map((r) => [r.stepCode, r.completedAt])) as Record<
    string,
    string | null
  >;

export const saveProcurementAction = async (
  raw: ProcurementInput,
): Promise<ProcurementSaveResult> => {
  try {
    const gate = await requireFeature(
      "edit_procurement",
      "Not authorized to update procurement.",
    );
    if (!gate.ok) return gate;

    const parsed = procurementInput.safeParse(raw);
    if (!parsed.success) return { ok: false, error: "Invalid procurement update." };
    const input = parsed.data;

    const db = requireDb();
    const [project] = await db
      .select()
      .from(projects)
      .where(eq(projects.id, input.projectId))
      .limit(1);
    if (!project) return { ok: false, error: "Project not found." };
    if (!project.endorsedToBacAt) {
      return { ok: false, error: "Endorse the project to BAC first." };
    }

    const abc = toNum(project.approvedBudget);
    const flags: ProcurementFlags = input.flags;
    if (flags.preProcurementSkipped && !canSkipPreProcurement(abc)) {
      return {
        ok: false,
        error: "The pre-procurement conference can be skipped only when ABC is ₱5M and below.",
      };
    }

    const sequenceError = validateProcurementSequence(
      input.completions.map((c) => c.stepCode),
      flags,
    );
    if (sequenceError) return { ok: false, error: sequenceError };

    const ordered = PROCUREMENT_STEPS.map((s) =>
      input.completions.find((c) => c.stepCode === s.code),
    ).filter((c): c is NonNullable<typeof c> => Boolean(c));
    const endorsedAt = project.endorsedToBacAt.getTime();
    let previous = endorsedAt;
    for (const c of ordered) {
      const at = new Date(c.completedAt).getTime();
      if (at < previous - 86_400_000) {
        return {
          ok: false,
          error: "Each procurement date must be on or after the previous step (and the endorsement date).",
        };
      }
      previous = at;
    }

    const stored = await db
      .select()
      .from(procurementCompletions)
      .where(eq(procurementCompletions.projectId, input.projectId));

    if (input.holdReason && ordered.length > stored.length) {
      return { ok: false, error: "Clear the hold before completing the next step." };
    }

    const beforeFlags: ProcurementFlags = {
      preProcurementSkipped: project.preProcurementSkipped,
      preBidExceptional: project.preBidExceptional,
      postQualExceptional: project.postQualExceptional,
      requiresHigherApproval: project.requiresHigherApproval,
    };
    const endorsedIso = project.endorsedToBacAt.toISOString();
    const beforeLabel = getProcurementStatusLabel({
      ...beforeFlags,
      endorsedToBacAt: endorsedIso,
      holdReason: project.holdReason,
      procurementByCode: toMap(
        stored.map((s) => ({ stepCode: s.stepCode, completedAt: s.completedAt.toISOString() })),
      ),
    });
    const afterLabel = getProcurementStatusLabel({
      ...flags,
      endorsedToBacAt: endorsedIso,
      holdReason: input.holdReason,
      procurementByCode: toMap(ordered),
    });

    await db
      .update(projects)
      .set({ ...flags, holdReason: input.holdReason, updatedAt: new Date() })
      .where(eq(projects.id, input.projectId));
    await db
      .delete(procurementCompletions)
      .where(eq(procurementCompletions.projectId, input.projectId));
    if (ordered.length) {
      await db.insert(procurementCompletions).values(
        ordered.map((c) => ({
          projectId: input.projectId,
          stepCode: c.stepCode,
          completedAt: new Date(c.completedAt),
          completedByUserId: gate.userId,
        })),
      );
    }

    if (beforeLabel !== afterLabel) {
      await db.insert(statusHistory).values({
        projectId: input.projectId,
        eventType: "procurement_step",
        fromValue: beforeLabel,
        toValue: afterLabel,
        actorUserId: gate.userId,
      });
      await notifySafely({
        projectId: input.projectId,
        publicId: project.publicId,
        projectName: project.name,
        event: "status_changed",
        detail: `Procurement status changed from ${beforeLabel} to ${afterLabel}.`,
        needsAssignment: false,
        phase: "procurement",
        actorEmail: gate.email,
      });
    }

    revalidateProcurementPages();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Save failed." };
  }
};
