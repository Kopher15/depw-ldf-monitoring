import assert from "node:assert/strict";
import { getAssignmentMetrics } from "../lib/personnel/assignment-metrics";
import { projectToRow } from "../lib/data/project-row";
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
  endorsedToBacAt: null,
  procurementCompletions: [],
  preProcurementSkipped: false,
  preBidExceptional: false,
  postQualExceptional: false,
  requiresHigherApproval: false,
  isEndorsed: false,
  procurementByCode: {},
  procurementPercent: 0,
  isNtpIssued: false,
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
  powePreparerId: "e1",
  completionByCode: { drafting_done: "2025-01-01T00:00:00.000Z" },
};

const cancelledDone: ProjectRow = {
  ...done,
  id: "3",
  publicId: "HOR-25-03",
  holdReason: "realigned_cancelled",
};

const cancelledUnfinished: ProjectRow = {
  ...pending,
  id: "4",
  publicId: "HOR-25-04",
  holdReason: "realigned_cancelled",
};

const m = getAssignmentMetrics("p1", [done, pending, cancelledDone, cancelledUnfinished]);
assert.equal(m.assigned, 4);
assert.equal(m.done, 2, "cancelled after the task was done still counts as accomplished");
assert.equal(m.pending, 1, "cancelled projects are never backlog");
assert.equal(m.cancelledUnfinished, 1);
assert.deepEqual(
  m.projects.map((p) => p.publicId),
  ["HOR-25-02", "HOR-25-01", "HOR-25-03", "HOR-25-04"],
);

const estimator = getAssignmentMetrics("e1", [done]);
assert.equal(estimator.done, 0, "estimator is not done at Drafting Done");
assert.equal(estimator.pending, 1);

const selfDrafted: ProjectRow = {
  ...done,
  id: "5",
  powePreparerId: "p1",
  completionByCode: { drafting_done: "2025-01-01T00:00:00.000Z" },
};
assert.equal(
  getAssignmentMetrics("p1", [selfDrafted]).done,
  0,
  "estimator who also drafts finishes at Plans & POWE Done",
);

const legacy = projectToRow({
  ...base,
  id: "6",
  publicId: "HOR-25-06",
  name: "Legacy Rd",
  location: "C",
  approvedBudget: 1,
  plansPreparerId: "p1",
  completions: [
    { stepCode: "plans_powe_ongoing", completedAt: "2024-01-01T00:00:00" },
    { stepCode: "plans_powe_done", completedAt: "2024-02-01T00:00:00" },
  ],
});
assert.equal(legacy.completionByCode.drafting_done, "2024-02-01T00:00:00", "drafting implied by later steps");
assert.equal(getAssignmentMetrics("p1", [legacy]).done, 1);
console.log("assignment-metrics ok");
