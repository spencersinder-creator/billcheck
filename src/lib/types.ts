import { z } from "zod";

export const US_STATES = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","PR",
] as const;

export const InsuranceType = z.enum(["employer", "aca", "medicare", "medicaid", "none"]);
export type InsuranceType = z.infer<typeof InsuranceType>;

export const Goal = z.enum(["lower", "errors", "appeal"]);
export type Goal = z.infer<typeof Goal>;

export const Intake = z.object({
  state: z.enum(US_STATES),
  insuranceType: InsuranceType,
  goal: Goal,
});
export type Intake = z.infer<typeof Intake>;

export const INSURANCE_LABELS: Record<InsuranceType, string> = {
  employer: "Through a job (employer plan)",
  aca: "Marketplace / ACA plan",
  medicare: "Medicare",
  medicaid: "Medicaid",
  none: "No insurance",
};

export const GOAL_LABELS: Record<Goal, string> = {
  lower: "Lower my bill",
  errors: "Find and fix errors",
  appeal: "Appeal a denied claim",
};

export const CaseStatus = z.enum(["new", "analyzed", "letter_ready", "sent", "waiting", "resolved"]);
export type CaseStatus = z.infer<typeof CaseStatus>;

export const STATUS_LABELS: Record<CaseStatus, string> = {
  new: "Uploaded",
  analyzed: "Reviewed",
  letter_ready: "Letter ready",
  sent: "Letter sent",
  waiting: "Waiting for reply",
  resolved: "Resolved",
};

export const LetterType = z.enum(["itemized_request", "dispute", "appeal", "financial_assistance"]);
export type LetterType = z.infer<typeof LetterType>;

export const LETTER_LABELS: Record<LetterType, string> = {
  itemized_request: "Request for an itemized bill",
  dispute: "Billing dispute letter",
  appeal: "Insurance appeal letter",
  financial_assistance: "Financial assistance (charity care) request",
};
