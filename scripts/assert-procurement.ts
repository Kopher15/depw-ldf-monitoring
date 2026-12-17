import assert from "node:assert/strict";
import { canUse } from "../lib/auth/access";
import {
  canFillDraftsmanSlot,
  canFillEstimatorSlot,
  isUnassigned,
} from "../lib/process/assignment";
import {
  buildProcurementTimeline,
  canSkipPreProcurement,
  getMaxDays,
  validateProcurementSequence,
  type ProcurementFlags,
} from "../lib/process/procurement";

const flags: ProcurementFlags = {
  preProcurementSkipped: false,
  preBidExceptional: false,
  postQualExceptional: false,
  requiresHigherApproval: false,
};

// Supervisor passes every feature; editor cannot assign; viewer nothing.
assert.equal(canUse("supervisor", "assign_personnel"), true);
assert.equal(canUse("supervisor", "edit_procurement"), true);
assert.equal(canUse("secretary", "assign_personnel"), false);
assert.equal(canUse("secretary", "edit_projects"), true);
assert.equal(canUse("division_head", "edit_projects"), false);

// Draftsman can never fill the estimator slot.
assert.equal(canFillEstimatorSlot("draftsman"), false);
assert.equal(canFillEstimatorSlot("estimator"), true);
assert.equal(canFillDraftsmanSlot("estimator"), true);
assert.equal(canFillDraftsmanSlot(null), false);

assert.equal(
  isUnassigned({ isEndorsed: false, powePreparerId: null, holdReason: null }),
  true,
);
assert.equal(
  isUnassigned({ isEndorsed: true, powePreparerId: null, holdReason: null }),
  false,
);

// ABC thresholds.
assert.equal(canSkipPreProcurement(5_000_000), true);
assert.equal(canSkipPreProcurement(5_000_001), false);
assert.equal(getMaxDays("bid_submission", 50_000_000, flags), 50);
assert.equal(getMaxDays("bid_submission", 50_000_001, flags), 65);
assert.equal(getMaxDays("noa", 10_000_000, flags), 4);
assert.equal(getMaxDays("noa", 60_000_000, flags), 7);
assert.equal(getMaxDays("ntp", 60_000_000, flags), 7);
assert.equal(getMaxDays("post_qualification", 1, { ...flags, postQualExceptional: true }), 45);

// Sequence: in order only; higher approval N/A unless flagged.
assert.equal(validateProcurementSequence(["pre_procurement", "advertisement"], flags), null);
assert.match(validateProcurementSequence(["advertisement"], flags) ?? "", /in order/);
assert.match(
  validateProcurementSequence(["higher_approval"], flags) ?? "",
  /does not apply/,
);

// Clock: advertisement due 7 days after pre-procurement; bids anchored on ad end.
const endorsed = "2026-01-01T04:00:00.000Z";
const cells = buildProcurementTimeline(
  {
    ...flags,
    endorsedToBacAt: endorsed,
    approvedBudget: 10_000_000,
    holdReason: null,
    procurementByCode: {
      pre_procurement: "2026-01-02T04:00:00.000Z",
      advertisement: "2026-01-12T04:00:00.000Z",
      pre_bid: "2026-01-20T04:00:00.000Z",
      bid_submission: "2026-01-25T04:00:00.000Z",
    },
  },
  new Date("2026-01-27T04:00:00.000Z"),
);
const ad = cells.find((c) => c.code === "advertisement");
assert.equal(ad?.state, "done");
assert.equal(ad?.lateBy, 3);
const preBid = cells.find((c) => c.code === "pre_bid");
assert.match(preBid?.warning ?? "", /needs at least 12/);
const evaluation = cells.find((c) => c.code === "bid_evaluation");
assert.equal(evaluation?.state, "current");
assert.equal(evaluation?.daysLeft, 5);
assert.equal(cells.find((c) => c.code === "higher_approval")?.state, "na");

console.log("procurement ok");
