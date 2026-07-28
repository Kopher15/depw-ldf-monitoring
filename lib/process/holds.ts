export type HoldReason =
  | "pending_cpdo_endorsement"
  | "private_property_issue"
  | "pending_consent_deed"
  | "realigned_cancelled"
  | "co_city_architect"
  | "co_other_office"
  | "other";

export const HOLD_FROM_STATUS: Record<string, HoldReason> = {
  "On Hold — Pending CPDO Endorsement": "pending_cpdo_endorsement",
  "On Hold — Private Property Issue": "private_property_issue",
  "On Hold — Pending Consent/Deed of Donation": "pending_consent_deed",
  "Realigned / Cancelled": "realigned_cancelled",
  "C/O City Architect": "co_city_architect",
  "C/O Other Office": "co_other_office",
  "Other remarks": "other",
};

export const HOLD_LABELS: Record<HoldReason, string> = {
  pending_cpdo_endorsement: "On Hold — Pending CPDO Endorsement",
  private_property_issue: "On Hold — Private Property Issue",
  pending_consent_deed: "On Hold — Pending Consent/Deed of Donation",
  realigned_cancelled: "Realigned / Cancelled",
  co_city_architect: "C/O City Architect",
  co_other_office: "C/O Other Office",
  other: "Other remarks",
};

/** Statuses that mean the project already passed ABC (post-v1 scope). */
export const POST_ABC_STATUSES = new Set([
  "For Bidding",
  "Bid Out / Awarded",
  "On-going Construction",
  "Completed",
]);
