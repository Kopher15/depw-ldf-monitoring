import type { HoldReason } from "@/lib/process/holds";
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

export type SeedPersonnel = {
  id: string;
  displayName: string;
  notes: string | null;
  isActive: boolean;
};

export type SeedAllowlist = {
  id: string;
  email: string;
  role: "secretary" | "division_head";
  displayName: string | null;
  isActive: boolean;
};

export type SeedCompletion = {
  stepCode: string;
  completedAt: string;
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
  powePreparerId: string | null;
  plansPreparerId: string | null;
  powePreparerName: string | null;
  plansPreparerName: string | null;
  holdReason: HoldReason | null;
  remarks: string | null;
  excelStatus: string | null;
  createdAt: string;
  completions: SeedCompletion[];
};

export type SeedPayload = {
  generatedAt: string;
  source: string;
  processSteps: SeedStep[];
  personnel: SeedPersonnel[];
  projects: SeedProject[];
  allowlist?: SeedAllowlist[];
};

export type ProjectRow = SeedProject & {
  percentComplete: number;
  completionByCode: Record<string, string | null>;
  currentStepCode: string | null;
  isAbcComplete: boolean;
};
