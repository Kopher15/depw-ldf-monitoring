import assert from "node:assert/strict";
import { getAssignmentMetrics } from "../lib/personnel/assignment-metrics";
import type { ProjectRow } from "../lib/data/types";

const base = {
  itemNo: null,
  ldfYear: 2025,
  section: "horizontal" as const,
  poweAmount: null,
  powePreparerId: null,
  plansPreparerId: null,
  powePreparerName: null,
  plansPreparerName: null,
  accountCode: null,
  legacyProjectCode: null,
  holdReason: null,
  remarks: null,
  excelStatus: null,
  createdAt: "2025-01-01T00:00:00.000Z",
  completions: [],
  percentComplete: 0,
  completionByCode: {} as Record<string, string>,
  currentStepCode: null,
  isAbcComplete: false,
};

const pending: ProjectRow = {
  ...base,
  id: "1",
  publicId: "HOR-25-02",
  name: "Pending Rd",
  location: "A",
  approvedBudget: 1,
  powePreparerId: "p1",
  completionByCode: {},
};

const done: ProjectRow = {
  ...base,
  id: "2",
  publicId: "HOR-25-01",
  name: "Done Rd",
  location: "B",
  approvedBudget: 2,
  plansPreparerId: "p1",
  completionByCode: { plans_powe_done: "2025-01-01T00:00:00.000Z" },
};

const m = getAssignmentMetrics("p1", [done, pending]);
assert.equal(m.assigned, 2);
assert.equal(m.done, 1);
assert.equal(m.pending, 1);
assert.deepEqual(
  m.projects.map((p) => p.publicId),
  ["HOR-25-02", "HOR-25-01"],
);
console.log("assignment-metrics ok");
