import { SECTION_PREFIX, type SectionCode } from "@/lib/process/steps";

export const buildPublicId = (
  section: SectionCode,
  ldfYear: number,
  sequence: number,
): string => {
  const prefix = SECTION_PREFIX[section];
  const yy = String(ldfYear).slice(-2);
  const nn = String(sequence).padStart(2, "0");
  return `${prefix}-${yy}-${nn}`;
};

export const parseSection = (raw: string): SectionCode | null => {
  const v = raw.trim().toLowerCase();
  if (v === "horizontal") return "horizontal";
  if (v === "vertical") return "vertical";
  if (
    v === "other" ||
    v === "other structures" ||
    v === "other infrastructure" ||
    v === "other structure"
  ) {
    return "other";
  }
  return null;
};
