import {
  PROCESS_STEPS,
  SECTION_PREFIX,
  type SectionCode,
} from "@/lib/process/steps";
import { buildPublicId } from "@/lib/process/public-id";
import type { ProjectRow } from "@/lib/data/types";

const emptyCompletions = (): ProjectRow["completionByCode"] => {
  const map: Record<string, string | null> = {};
  for (const step of PROCESS_STEPS) {
    map[step.code] = null;
  }
  return map;
};

export const nextPublicId = (
  existing: Array<{ publicId: string; section: SectionCode; ldfYear: number }>,
  section: SectionCode,
  ldfYear: number,
): string => {
  const prefix = SECTION_PREFIX[section];
  const yy = String(ldfYear).slice(-2);
  const re = new RegExp(`^${prefix}-${yy}-(\\d+)$`, "i");
  let max = 0;
  for (const p of existing) {
    const m = p.publicId.match(re);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return buildPublicId(section, ldfYear, max + 1);
};

export const createBlankProject = (
  existing: Array<{ publicId: string; section: SectionCode; ldfYear: number }>,
  defaults?: { ldfYear?: number; section?: SectionCode },
): ProjectRow => {
  const ldfYear = defaults?.ldfYear ?? new Date().getFullYear();
  const section = defaults?.section ?? "horizontal";
  const publicId = nextPublicId(existing, section, ldfYear);
  const now = new Date().toISOString();

  return {
    id: crypto.randomUUID(),
    publicId,
    itemNo: null,
    ldfYear,
    section,
    name: "",
    location: null,
    approvedBudget: null,
    poweAmount: null,
    accountCode: null,
    legacyProjectCode: null,
    powePreparerId: null,
    plansPreparerId: null,
    powePreparerName: null,
    plansPreparerName: null,
    holdReason: null,
    remarks: null,
    excelStatus: null,
    createdAt: now,
    completions: [],
    percentComplete: 0,
    completionByCode: emptyCompletions(),
    currentStepCode: PROCESS_STEPS[0]?.code ?? null,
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
};
