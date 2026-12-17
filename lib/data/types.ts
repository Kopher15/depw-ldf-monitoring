import type { AppRole } from "@/lib/auth/access";
import type { HoldReason } from "@/lib/process/holds";
import type { ProcurementFlags } from "@/lib/process/procurement";
import type { SectionCode } from "@/lib/process/steps";

export type SeedStep = {
  id: string;
  code: string;
  label: string;
  description: string;
  sortOrder: number;
  countsAsPending: boolean;
  isActive: boolean;
};

export type PersonnelCategory = "estimator" | "draftsman";

export type SeedPersonnel = {
  id: string;
  displayName: string;
  /** Null = unclassified; not offered in assignment lists. */
  category: PersonnelCategory | null;
  notes: string | null;
  isActive: boolean;
};

export type SeedAllowlist = {
  id: string;
  email: string;
  role: AppRole;
  displayName: string | null;
  isActive: boolean;
};

export type SeedCompletion = {
  stepCode: string;
  completedAt: string;
};

export type ProcurementFields = ProcurementFlags & {
  endorsedToBacAt: string | null;
  procurementCompletions: SeedCompletion[];
};

export type SeedProject = {
  id: string;
  publicId: string;
  itemNo: number | string | null;
  ldfYear: number;
  section: SectionCode;
  name: string;
  location: string | null;
  approvedBudget: number | null;
  poweAmount: number | null;
  accountCode: string | null;
  legacyProjectCode: string | null;
  /** Estimator slot. */
  powePreparerId: string | null;
  /** Draftsman slot (may be the same person as the estimator). */
  plansPreparerId: string | null;
  powePreparerName: string | null;
  plansPreparerName: string | null;
  holdReason: HoldReason | null;
  remarks: string | null;
  excelStatus: string | null;
  createdAt: string;
  completions: SeedCompletion[];
} & Partial<ProcurementFields>;

export type SeedPayload = {
  generatedAt: string;
  source: string;
  processSteps: SeedStep[];
  personnel: Array<Omit<SeedPersonnel, "category"> & Partial<Pick<SeedPersonnel, "category">>>;
  projects: SeedProject[];
  allowlist?: SeedAllowlist[];
};

export type ProjectRow = SeedProject &
  ProcurementFields & {
    percentComplete: number;
    completionByCode: Record<string, string | null>;
    currentStepCode: string | null;
    isAbcComplete: boolean;
    isEndorsed: boolean;
    procurementByCode: Record<string, string | null>;
    procurementPercent: number;
    isNtpIssued: boolean;
  };
