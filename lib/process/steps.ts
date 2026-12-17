export type SectionCode = "horizontal" | "vertical" | "other";

export type ProcessStepDef = {
  code: string;
  label: string;
  description: string;
  sortOrder: number;
  countsAsPending: boolean;
};

/** STATUS REF steps from For Inspection through ABC Done; sortOrder follows list order. */
export const PROCESS_STEPS: ProcessStepDef[] = (
  [
    {
      code: "for_inspection",
      label: "For Inspection",
      description: "Project endorsed; awaiting ocular inspection.",
      countsAsPending: true,
    },
    {
      code: "survey_ongoing",
      label: "Survey On-going",
      description: "Inspection done; survey work in progress.",
      countsAsPending: true,
    },
    {
      code: "plans_powe_ongoing",
      label: "Plans & POWE On-going",
      description: "Design and cost estimate (POWE) being prepared.",
      countsAsPending: true,
    },
    {
      code: "drafting_done",
      label: "Drafting Done /turned over to Estimator",
      description: "Plans drafted and turned over to the estimator for the POWE.",
      countsAsPending: true,
    },
    {
      code: "plans_powe_done",
      label: "Plans & POWE Done",
      description: "Plans and POWE finalized and approved.",
      countsAsPending: false,
    },
    {
      code: "plans_powe_mayor",
      label: "Plans & POWE for signature /Mayor's",
      description: "Plans & POWE routed for the Mayor’s signature.",
      countsAsPending: false,
    },
    {
      code: "caa_processing",
      label: "CAA Processing",
      description: "Certificate of Availability of Appropriation being prepared.",
      countsAsPending: false,
    },
    {
      code: "caa_cbo",
      label: "CAA for signature /CBO",
      description: "CAA routed to the City Budget Office for signature.",
      countsAsPending: false,
    },
    {
      code: "caf_processing",
      label: "CAF processing",
      description: "Certificate of Availability of Funds being prepared.",
      countsAsPending: false,
    },
    {
      code: "caf_cto",
      label: "CAF for signature /CTO",
      description: "CAF routed to the City Treasurer’s Office for signature.",
      countsAsPending: false,
    },
    {
      code: "caa_caf_enabling",
      label: "CAA, CAF Done/ for Enabling resolution",
      description: "CAA & CAF complete; awaiting enabling resolution.",
      countsAsPending: false,
    },
    {
      code: "ppmp_processing",
      label: "PPMP Processing",
      description: "Project Procurement Management Plan being prepared.",
      countsAsPending: false,
    },
    {
      code: "ppmp_cbo",
      label: "PPMP for signature /CBO",
      description: "PPMP routed to the City Budget Office for signature.",
      countsAsPending: false,
    },
    {
      code: "ppmp_gilfer",
      label: "PPMP Done /endorsed to Gilfer",
      description: "PPMP complete; endorsed to Gilfer.",
      countsAsPending: false,
    },
    {
      code: "abc_processing",
      label: "ABC Processing",
      description: "Approved Budget for the Contract being prepared.",
      countsAsPending: false,
    },
    {
      code: "abc_cpdo",
      label: "ABC for signature /CPDO",
      description: "ABC routed to CPDO for signature.",
      countsAsPending: false,
    },
    {
      code: "abc_cbo",
      label: "ABC for signature /CBO",
      description: "ABC routed to the City Budget Office for signature.",
      countsAsPending: false,
    },
    {
      code: "abc_cto",
      label: "ABC for signature /CTO",
      description: "ABC routed to the City Treasurer’s Office for signature.",
      countsAsPending: false,
    },
    {
      code: "abc_mayor",
      label: "ABC for signature /Mayor",
      description: "ABC routed for the Mayor’s signature.",
      countsAsPending: false,
    },
    {
      code: "abc_done",
      label: "ABC Done /endorsed to Gilfer",
      description: "ABC complete; endorsed to Gilfer.",
      countsAsPending: false,
    },
  ] satisfies Array<Omit<ProcessStepDef, "sortOrder">>
).map((step, i) => ({ ...step, sortOrder: i + 1 }));

/** Drafter's task is finished here; the estimator's at Plans & POWE Done. */
export const DRAFTING_DONE_CODE = "drafting_done";
export const PLANS_POWE_DONE_CODE = "plans_powe_done";

/**
 * Records made before the drafting stage existed skip it. When any later step is
 * complete, drafting is implied done on the date of the earliest later step.
 */
export const withImpliedDrafting = <T extends { stepCode: string; completedAt: string }>(
  completions: T[],
): Array<T | { stepCode: string; completedAt: string }> => {
  if (completions.some((c) => c.stepCode === DRAFTING_DONE_CODE)) return completions;
  const draftingOrder =
    PROCESS_STEPS.find((s) => s.code === DRAFTING_DONE_CODE)?.sortOrder ?? 0;
  const later = completions
    .filter(
      (c) =>
        (PROCESS_STEPS.find((s) => s.code === c.stepCode)?.sortOrder ?? 0) >
        draftingOrder,
    )
    .sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  const first = later[0];
  if (!first) return completions;
  return [...completions, { stepCode: DRAFTING_DONE_CODE, completedAt: first.completedAt }];
};
export const ABC_DONE_CODE = "abc_done";

export const SECTION_PREFIX: Record<SectionCode, string> = {
  horizontal: "HOR",
  vertical: "VER",
  other: "OTH",
};

export const SECTION_LABELS: Record<SectionCode, string> = {
  horizontal: "Horizontal",
  vertical: "Vertical",
  other: "Other structures",
};

export const labelToStepCode = new Map(
  PROCESS_STEPS.map((s) => [s.label, s.code] as const),
);
