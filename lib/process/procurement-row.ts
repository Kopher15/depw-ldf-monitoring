import type { ProjectRow } from "@/lib/data/types";
import { getApplicableSteps, PROCUREMENT_STEPS } from "@/lib/process/procurement";

type RowWithoutProcurement = Omit<
  ProjectRow,
  "isEndorsed" | "procurementByCode" | "procurementPercent" | "isNtpIssued"
>;

/** Derives procurement display fields from stored completions and flags. */
export const withProcurement = (row: RowWithoutProcurement): ProjectRow => {
  const procurementByCode: Record<string, string | null> = {};
  for (const s of PROCUREMENT_STEPS) procurementByCode[s.code] = null;
  for (const c of row.procurementCompletions) {
    procurementByCode[c.stepCode] = c.completedAt;
  }
  const applicable = getApplicableSteps(row);
  const done = applicable.filter((s) => procurementByCode[s.code]).length;
  const isEndorsed = Boolean(row.endorsedToBacAt);
  return {
    ...row,
    isEndorsed,
    procurementByCode,
    procurementPercent: applicable.length
      ? Math.round((done / applicable.length) * 100)
      : 0,
    isNtpIssued: isEndorsed && applicable.length > 0 && done === applicable.length,
  };
};
