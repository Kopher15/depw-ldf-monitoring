import type { PersonnelCategory } from "@/lib/data/types";

type AssignableProject = {
  isEndorsed: boolean;
  powePreparerId: string | null;
  holdReason: string | null;
};

/** Planning-phase project with no Estimator. Cancelled projects never need one. */
export const isUnassigned = (p: AssignableProject): boolean =>
  !p.isEndorsed && !p.powePreparerId && p.holdReason !== "realigned_cancelled";

export const PERSONNEL_CATEGORY_LABELS: Record<PersonnelCategory, string> = {
  estimator: "Estimator",
  draftsman: "Draftsman",
};

/** Estimator slot accepts only Estimators. */
export const canFillEstimatorSlot = (category: PersonnelCategory | null) =>
  category === "estimator";

/** Draftsman slot accepts Draftsmen and Estimators who also prepare the plans. */
export const canFillDraftsmanSlot = (category: PersonnelCategory | null) =>
  category === "estimator" || category === "draftsman";
