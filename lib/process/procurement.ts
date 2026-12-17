import { HOLD_LABELS, type HoldReason } from "@/lib/process/holds";

export type ProcurementStepCode =
  | "pre_procurement"
  | "advertisement"
  | "pre_bid"
  | "bid_submission"
  | "bid_evaluation"
  | "post_qualification"
  | "noa"
  | "contract_signing"
  | "higher_approval"
  | "ntp";

export type ProcurementStepDef = {
  code: ProcurementStepCode;
  label: string;
  /** Plain-language statutory rule (2016 IRR of RA 9184, infrastructure). */
  rule: string;
};

export const PROCUREMENT_STEPS: ProcurementStepDef[] = [
  {
    code: "pre_procurement",
    label: "Pre-procurement conference",
    rule: "As needed before advertisement. Optional when ABC is ₱5M and below.",
  },
  {
    code: "advertisement",
    label: "Advertisement & posting",
    rule: "Invitation to Bid posted continuously for 7 calendar days.",
  },
  {
    code: "pre_bid",
    label: "Pre-bid conference",
    rule: "At least 12 calendar days before bid submission (30 in exceptional cases).",
  },
  {
    code: "bid_submission",
    label: "Submission & opening of bids",
    rule: "On or before day 50 from the last day of advertisement (day 65 when ABC is above ₱50M).",
  },
  {
    code: "bid_evaluation",
    label: "Bid evaluation",
    rule: "Within 7 calendar days from the deadline for receipt of bids.",
  },
  {
    code: "post_qualification",
    label: "Post-qualification",
    rule: "Within 12 calendar days (45 in exceptional cases).",
  },
  {
    code: "noa",
    label: "BAC recommendation & NOA",
    rule: "HoPE acts within 4 calendar days (7 when ABC is above ₱50M).",
  },
  {
    code: "contract_signing",
    label: "Contract signing",
    rule: "Within 10 calendar days from receipt of the NOA.",
  },
  {
    code: "higher_approval",
    label: "Higher-authority approval",
    rule: "If required: within 5 calendar days (20 when ABC is above ₱50M).",
  },
  {
    code: "ntp",
    label: "Notice to Proceed",
    rule: "Within 2 calendar days after contract approval (7 when ABC is above ₱50M).",
  },
];

export const PROCUREMENT_LABELS = Object.fromEntries(
  PROCUREMENT_STEPS.map((s) => [s.code, s.label]),
) as Record<ProcurementStepCode, string>;

export const PRE_PROCUREMENT_OPTIONAL_MAX_ABC = 5_000_000;
export const HIGH_ABC_THRESHOLD = 50_000_000;

export type ProcurementFlags = {
  preProcurementSkipped: boolean;
  preBidExceptional: boolean;
  postQualExceptional: boolean;
  requiresHigherApproval: boolean;
};

export const isHighAbc = (abc: number | null): boolean =>
  abc != null && Number(abc) > HIGH_ABC_THRESHOLD;

export const canSkipPreProcurement = (abc: number | null): boolean =>
  abc != null && Number(abc) <= PRE_PROCUREMENT_OPTIONAL_MAX_ABC;

export const isStepApplicable = (
  code: ProcurementStepCode,
  flags: ProcurementFlags,
): boolean => {
  if (code === "pre_procurement") return !flags.preProcurementSkipped;
  if (code === "higher_approval") return flags.requiresHigherApproval;
  return true;
};

export const getApplicableSteps = (
  flags: ProcurementFlags,
): ProcurementStepDef[] =>
  PROCUREMENT_STEPS.filter((s) => isStepApplicable(s.code, flags));

/** Statutory maximum calendar days counted from the previous stage's end; null when the law sets none. */
export const getMaxDays = (
  code: ProcurementStepCode,
  abc: number | null,
  flags: ProcurementFlags,
): number | null => {
  const high = isHighAbc(abc);
  switch (code) {
    case "advertisement":
      return 7;
    case "bid_submission":
      return high ? 65 : 50;
    case "bid_evaluation":
      return 7;
    case "post_qualification":
      return flags.postQualExceptional ? 45 : 12;
    case "noa":
      return high ? 7 : 4;
    case "contract_signing":
      return 10;
    case "higher_approval":
      return high ? 20 : 5;
    case "ntp":
      return high ? 7 : 2;
    default:
      return null;
  }
};

export const getPreBidMinGap = (flags: ProcurementFlags): number =>
  flags.preBidExceptional ? 30 : 12;

const DAY_MS = 86_400_000;

const startOfDay = (d: Date): number =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export const daysBetween = (from: Date, to: Date): number =>
  Math.round((startOfDay(to) - startOfDay(from)) / DAY_MS);

const addDays = (d: Date, n: number): Date => {
  const out = new Date(d);
  out.setDate(out.getDate() + n);
  return out;
};

export type ProcurementCellState = "done" | "current" | "pending" | "na";

export type ProcurementCell = {
  code: ProcurementStepCode;
  state: ProcurementCellState;
  completedAt: string | null;
  maxDays: number | null;
  dueAt: string | null;
  /** Positive = days remaining, negative = overdue (current step only). */
  daysLeft: number | null;
  /** Days a completed step finished past its limit. */
  lateBy: number | null;
  earliestAt: string | null;
  warning: string | null;
};

export type ProcurementTimelineInput = ProcurementFlags & {
  endorsedToBacAt: string | null;
  approvedBudget: number | null;
  holdReason: HoldReason | null;
  procurementByCode: Record<string, string | null>;
};

export const buildProcurementTimeline = (
  input: ProcurementTimelineInput,
  now: Date = new Date(),
): ProcurementCell[] => {
  const flags: ProcurementFlags = input;
  let anchor = input.endorsedToBacAt ? new Date(input.endorsedToBacAt) : null;
  let adEnd: Date | null = null;
  let preBidAt: Date | null = null;
  let foundCurrent = false;

  const cells = PROCUREMENT_STEPS.map((step): ProcurementCell => {
    const base: ProcurementCell = {
      code: step.code,
      state: "pending",
      completedAt: null,
      maxDays: null,
      dueAt: null,
      daysLeft: null,
      lateBy: null,
      earliestAt: null,
      warning: null,
    };
    if (!isStepApplicable(step.code, flags)) return { ...base, state: "na" };

    const maxDays = getMaxDays(step.code, input.approvedBudget, flags);
    const stepAnchor = step.code === "bid_submission" ? (adEnd ?? anchor) : anchor;
    const due =
      stepAnchor && maxDays != null && !foundCurrent
        ? addDays(stepAnchor, maxDays)
        : null;
    const completed = input.procurementByCode[step.code];

    let earliest: Date | null = null;
    if (step.code === "bid_submission" && preBidAt) {
      earliest = addDays(preBidAt, getPreBidMinGap(flags));
    }

    if (completed && !foundCurrent) {
      const at = new Date(completed);
      const late = due ? daysBetween(due, at) : null;
      if (step.code === "advertisement") adEnd = at;
      if (step.code === "pre_bid") preBidAt = at;
      anchor = at;
      return {
        ...base,
        state: "done",
        completedAt: completed,
        maxDays,
        dueAt: due?.toISOString() ?? null,
        lateBy: late != null && late > 0 ? late : null,
        earliestAt: earliest?.toISOString() ?? null,
      };
    }

    if (!foundCurrent) {
      foundCurrent = true;
      if (input.holdReason) return { ...base, maxDays };
      return {
        ...base,
        state: "current",
        maxDays,
        dueAt: due?.toISOString() ?? null,
        daysLeft: due ? daysBetween(now, due) : null,
        earliestAt: earliest?.toISOString() ?? null,
      };
    }
    return { ...base, maxDays };
  });

  const preBid = cells.find((c) => c.code === "pre_bid");
  const bids = cells.find((c) => c.code === "bid_submission");
  if (preBid?.completedAt && bids?.completedAt) {
    const gap = daysBetween(new Date(preBid.completedAt), new Date(bids.completedAt));
    const min = getPreBidMinGap(flags);
    if (gap < min) {
      preBid.warning = `Only ${gap} day${gap === 1 ? "" : "s"} before bids; needs at least ${min}.`;
    }
  }
  return cells;
};

/** Returns an error when completions are not the first N applicable steps in order. */
export const validateProcurementSequence = (
  completedCodes: string[],
  flags: ProcurementFlags,
): string | null => {
  const applicable = getApplicableSteps(flags).map((s) => s.code as string);
  const done = new Set(completedCodes);
  for (const code of done) {
    if (!applicable.includes(code)) {
      return `${PROCUREMENT_LABELS[code as ProcurementStepCode] ?? code} does not apply to this project.`;
    }
  }
  let gap = false;
  for (const code of applicable) {
    if (done.has(code) && gap) {
      return "Procurement steps must be completed in order.";
    }
    if (!done.has(code)) gap = true;
  }
  return null;
};

export const getProcurementStatusLabel = (input: {
  endorsedToBacAt: string | null;
  holdReason: HoldReason | null;
  procurementByCode: Record<string, string | null>;
} & ProcurementFlags): string => {
  if (!input.endorsedToBacAt) return "Not endorsed";
  if (input.holdReason) return HOLD_LABELS[input.holdReason];
  const applicable = getApplicableSteps(input);
  const done = applicable.filter((s) => input.procurementByCode[s.code]);
  if (done.length === applicable.length) return "NTP issued";
  const last = done[done.length - 1];
  return last ? last.label : "Endorsed to BAC";
};
