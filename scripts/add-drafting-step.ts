/**
 * Adds the "Drafting Done" planning step to Neon, renumbers step order to match
 * lib/process/steps.ts, and backfills drafting completions for projects that
 * already passed it. Safe to re-run; nothing is deleted.
 * Usage: npm run db:add-drafting-step
 */
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq, sql } from "drizzle-orm";
import { processSteps, projectStepCompletions } from "../lib/db/schema";
import { DRAFTING_DONE_CODE, PROCESS_STEPS } from "../lib/process/steps";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const db = drizzle(neon(url));

  const draftingDef = PROCESS_STEPS.find((s) => s.code === DRAFTING_DONE_CODE);
  if (!draftingDef) throw new Error("Drafting step missing from PROCESS_STEPS");

  // Move every step out of the way first so the unique sort_order index never collides.
  console.log("Renumbering process steps…");
  await db.update(processSteps).set({ sortOrder: sql`${processSteps.sortOrder} + 1000` });

  const [existing] = await db
    .select({ id: processSteps.id })
    .from(processSteps)
    .where(eq(processSteps.code, DRAFTING_DONE_CODE))
    .limit(1);
  if (!existing) {
    console.log("Inserting Drafting Done step…");
    await db.insert(processSteps).values({
      code: draftingDef.code,
      label: draftingDef.label,
      description: draftingDef.description,
      sortOrder: 2000 + draftingDef.sortOrder,
      countsAsPending: draftingDef.countsAsPending,
      isActive: true,
    });
  }

  for (const step of PROCESS_STEPS) {
    await db
      .update(processSteps)
      .set({ sortOrder: step.sortOrder, label: step.label, countsAsPending: step.countsAsPending })
      .where(eq(processSteps.code, step.code));
  }

  const steps = await db.select().from(processSteps);
  const orderById = new Map(steps.map((s) => [s.id, s.sortOrder]));
  const draftingId = steps.find((s) => s.code === DRAFTING_DONE_CODE)?.id;
  if (!draftingId) throw new Error("Drafting step was not created");

  const completions = await db.select().from(projectStepCompletions);
  const byProject = new Map<string, typeof completions>();
  for (const c of completions) {
    const list = byProject.get(c.projectId) ?? [];
    list.push(c);
    byProject.set(c.projectId, list);
  }

  const backfill: Array<typeof projectStepCompletions.$inferInsert> = [];
  for (const [projectId, list] of byProject) {
    if (list.some((c) => c.stepId === draftingId)) continue;
    const later = list
      .filter((c) => (orderById.get(c.stepId) ?? 0) > draftingDef.sortOrder)
      .sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime());
    const first = later[0];
    if (first) {
      backfill.push({ projectId, stepId: draftingId, completedAt: first.completedAt });
    }
  }

  console.log(`Backfilling Drafting Done on ${backfill.length} project(s)…`);
  for (let i = 0; i < backfill.length; i += 200) {
    await db.insert(projectStepCompletions).values(backfill.slice(i, i + 200));
  }
  console.log("Drafting step ready.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
