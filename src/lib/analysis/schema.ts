import { z } from "zod";

export const FlagType = z.enum([
  "duplicate_charge",
  "upcoding",
  "unbundling",
  "service_not_received",
  "balance_billing",
  "missing_insurance_adjustment",
  "denial_overturnable",
  "not_itemized",
  "pricing_outlier",
  "other",
]);
export type FlagType = z.infer<typeof FlagType>;

export const Confidence = z.enum(["low", "medium", "high"]);
export type Confidence = z.infer<typeof Confidence>;

export const LineItem = z.object({
  date: z.string().nullable().describe("Date of service as written, or null"),
  code: z.string().nullable().describe("CPT/HCPCS/revenue code exactly as printed, or null. Never guess a code."),
  description: z.string().describe("Description exactly as printed"),
  quantity: z.number(),
  amount: z.number().describe("Charge in dollars for this line"),
  plainEnglish: z.string().describe("One short plain-English sentence explaining what this charge is"),
});
export type LineItem = z.infer<typeof LineItem>;

export const AiFlag = z.object({
  type: FlagType,
  title: z.string(),
  explanation: z.string().describe("Plain English, calm, 1-3 sentences. Say 'may' or 'looks like', never certain."),
  lineItemIndexes: z.array(z.number()).describe("0-based indexes into lineItems"),
  confidence: Confidence,
  estimatedImpact: z.number().nullable().describe("Dollars the person might save if this is fixed, or null if unknown"),
});
export type AiFlag = z.infer<typeof AiFlag>;

export const Extraction = z.object({
  readable: z.boolean().describe("false if the document could not be read or is not a medical bill/EOB/denial"),
  documentType: z.enum(["itemized_bill", "summary_bill", "eob", "denial_letter", "other"]),
  isItemized: z.boolean().describe("true only if individual services are listed with codes or line charges"),
  providerName: z.string().nullable(),
  providerAddress: z.string().nullable(),
  insurerName: z.string().nullable(),
  insurerAddress: z.string().nullable(),
  accountNumber: z.string().nullable(),
  claimNumber: z.string().nullable(),
  dateOfService: z.string().nullable(),
  statementDate: z.string().nullable(),
  denialDate: z.string().nullable().describe("ISO date (YYYY-MM-DD) of the denial notice, if any"),
  totals: z.object({
    billed: z.number().nullable(),
    insurancePaid: z.number().nullable(),
    adjustments: z.number().nullable(),
    patientOwes: z.number().nullable(),
  }),
  lineItems: z.array(LineItem),
  context: z.object({
    emergency: z.boolean(),
    outOfNetworkProvider: z.boolean(),
    inNetworkFacility: z.boolean(),
    insuranceApplied: z.boolean().describe("true if the document shows insurance payments or contractual adjustments"),
  }),
  denial: z
    .object({
      reason: z.string(),
      plainEnglish: z.string(),
      category: z.enum([
        "medical_necessity",
        "prior_authorization",
        "out_of_network",
        "coding_error",
        "missing_info",
        "not_covered",
        "timely_filing",
        "other",
      ]),
      deniedAmount: z.number().nullable(),
    })
    .nullable(),
  aiFlags: z.array(AiFlag),
  summary: z.string().describe("2-4 calm, plain-English sentences: what this document is and what it means for the person"),
  uncertainty: z.object({
    unsure: z.boolean(),
    reasons: z.array(z.string()),
  }),
});
export type Extraction = z.infer<typeof Extraction>;

export interface Flag {
  id: string;
  type: FlagType;
  title: string;
  explanation: string;
  lineItemIndexes: number[];
  confidence: Confidence;
  estimatedImpact: number | null;
  source: "rule" | "ai";
}

export interface Analysis {
  extraction: Extraction;
  flags: Flag[];
  possibleSavings: number;
  recommendedLetters: import("../types").LetterType[];
  nextSteps: string[];
  needsHuman: boolean;
  analyzedAt: string;
  mode: "claude" | "mock";
}
