export type SectionCode = "horizontal" | "vertical" | "other";

export type ProcessStepDef = {
  code: string;
  label: string;
  description: string;
  sortOrder: number;
  countsAsPending: boolean;
};

/** STATUS REF steps from For Inspection through ABC Done (v1). */
export const PROCESS_STEPS: ProcessStepDef[] = [
  {
    code: "for_inspection",
    label: "For Inspection",
    description: "Project endorsed; awaiting ocular inspection.",
    sortOrder: 1,
    countsAsPending: true,
  },
  {
    code: "survey_ongoing",
    label: "Survey On-going",
    description: "Inspection done; survey work in progress.",
    sortOrder: 2,
    countsAsPending: true,
  },
  {
    code: "plans_powe_ongoing",
    label: "Plans & POWE On-going",
    description: "Design and cost estimate (POWE) being prepared.",
    sortOrder: 3,
    countsAsPending: true,
  },
  {
    code: "plans_powe_done",
    label: "Plans & POWE Done",
    description: "Plans and POWE finalized and approved.",
    sortOrder: 4,
    countsAsPending: false,
  },
  {
    code: "plans_powe_mayor",
    label: "Plans & POWE for signature /Mayor's",
    description: "Plans & POWE routed for the Mayor’s signature.",
    sortOrder: 5,
    countsAsPending: false,
  },
  {
    code: "caa_processing",
    label: "CAA Processing",
    description: "Certificate of Availability of Appropriation being prepared.",
    sortOrder: 6,
    countsAsPending: false,
  },
  {
    code: "caa_cbo",
    label: "CAA for signature /CBO",
    description: "CAA routed to the City Budget Office for signature.",
    sortOrder: 7,
    countsAsPending: false,
  },
  {
    code: "caf_processing",
    label: "CAF processing",
    description: "Certificate of Availability of Funds being prepared.",
    sortOrder: 8,
    countsAsPending: false,
  },
  {
    code: "caf_cto",
    label: "CAF for signature /CTO",
    description: "CAF routed to the City Treasurer’s Office for signature.",
    sortOrder: 9,
    countsAsPending: false,
  },
  {
    code: "caa_caf_enabling",
    label: "CAA, CAF Done/ for Enabling resolution",
    description: "CAA & CAF complete; awaiting enabling resolution.",
    sortOrder: 10,
    countsAsPending: false,
  },
  {
    code: "ppmp_processing",
    label: "PPMP Processing",
    description: "Project Procurement Management Plan being prepared.",
    sortOrder: 11,
    countsAsPending: false,
  },
  {
    code: "ppmp_cbo",
    label: "PPMP for signature /CBO",
    description: "PPMP routed to the City Budget Office for signature.",
    sortOrder: 12,
    countsAsPending: false,
  },
  {
    code: "ppmp_gilfer",
    label: "PPMP Done /endorsed to Gilfer",
    description: "PPMP complete; endorsed to Gilfer.",
    sortOrder: 13,
    countsAsPending: false,
  },
  {
    code: "abc_processing",
    label: "ABC Processing",
    description: "Approved Budget for the Contract being prepared.",
    sortOrder: 14,
    countsAsPending: false,
  },
  {
    code: "abc_cpdo",
    label: "ABC for signature /CPDO",
    description: "ABC routed to CPDO for signature.",
    sortOrder: 15,
    countsAsPending: false,
  },
  {
    code: "abc_cbo",
    label: "ABC for signature /CBO",
    description: "ABC routed to the City Budget Office for signature.",
    sortOrder: 16,
    countsAsPending: false,
  },
  {
    code: "abc_cto",
    label: "ABC for signature /CTO",
    description: "ABC routed to the City Treasurer’s Office for signature.",
    sortOrder: 17,
    countsAsPending: false,
  },
  {
    code: "abc_mayor",
    label: "ABC for signature /Mayor",
    description: "ABC routed for the Mayor’s signature.",
    sortOrder: 18,
    countsAsPending: false,
  },
  {
    code: "abc_done",
    label: "ABC Done /endorsed to Gilfer",
    description: "ABC complete; endorsed to Gilfer.",
    sortOrder: 19,
    countsAsPending: false,
  },
];

export const PLANS_POWE_DONE_CODE = "plans_powe_done";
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
