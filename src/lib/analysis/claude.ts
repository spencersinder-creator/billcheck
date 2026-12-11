import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { Extraction } from "./schema";
import { INSURANCE_LABELS, GOAL_LABELS, type Intake } from "../types";

export const DEFAULT_MODEL = "claude-opus-5-5";

const SYSTEM = `You help everyday people in the United States understand medical bills, Explanation of Benefits (EOB) statements, and insurance denial letters.

How to read the document:
- Read every page, including photos taken on a phone at an angle. Transcribe line items exactly as printed. If something is cut off or blurry, leave it out and say so in uncertainty.reasons.
- Never invent or guess billing codes, amounts, dates, names or laws. If a code is not printed, use null.
- isItemized is true only when individual services are listed with their own charges.

How to explain:
- Write for a stressed person with no medical or billing background. Short sentences, calm tone, no jargon (or explain it in the same sentence).
- plainEnglish for each line: what the service is, in one sentence.

How to flag possible problems (aiFlags):
- Consider: duplicate charges, upcoding (a higher-level code than the visit seems to support, e.g. a level 5 ER visit for a minor problem), unbundling, charges for services that look unlikely to have been received, balance billing that may conflict with the federal No Surprises Act, missing insurance adjustments, prices far above typical, and denial reasons that are commonly overturned on appeal.
- Use "may", "looks like", "worth asking about". Never promise an outcome.
- confidence: high only when the document itself shows the problem (e.g. identical lines). medium when it's a common pattern that needs checking. low when it's a hunch.
- estimatedImpact: dollars the person might save if fixed, or null if you can't estimate. Never more than the charges involved.
- Only mention laws you are certain exist and apply. If unsure, don't mention any law.

If you are unsure about anything important, set uncertainty.unsure = true and explain why in plain English. This is not legal or medical advice.`;

type Media = { mime: string; data: Buffer };

function documentBlock(file: Media): Anthropic.Beta.BetaContentBlockParam {
  const data = file.data.toString("base64");
  if (file.mime === "application/pdf") {
    return { type: "document", source: { type: "base64", media_type: "application/pdf", data } };
  }
  return {
    type: "image",
    source: { type: "base64", media_type: file.mime as "image/jpeg" | "image/png" | "image/webp" | "image/gif", data },
  };
}

export async function extractWithClaude(files: Media[], intake: Intake): Promise<Extraction> {
  const client = new Anthropic(); // reads ANTHROPIC_API_KEY
  const response = await client.beta.messages.parse({
    model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: betaZodOutputFormat(Extraction) },
    // On a safety decline, the API re-runs the request on a fallback model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: [
          ...files.map(documentBlock),
          {
            type: "text",
            text: `About the person: lives in ${intake.state}; insurance: ${INSURANCE_LABELS[intake.insuranceType]}; goal: ${GOAL_LABELS[intake.goal]}.\nRead the document above and fill in every field.`,
          },
        ],
      },
    ],
  });

  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens" || !response.parsed_output) {
    return unreadable("We couldn't finish reading this document automatically.");
  }
  return response.parsed_output;
}

export function unreadable(reason: string): Extraction {
  return {
    readable: false,
    documentType: "other",
    isItemized: false,
    providerName: null,
    providerAddress: null,
    insurerName: null,
    insurerAddress: null,
    accountNumber: null,
    claimNumber: null,
    dateOfService: null,
    statementDate: null,
    denialDate: null,
    totals: { billed: null, insurancePaid: null, adjustments: null, patientOwes: null },
    lineItems: [],
    context: { emergency: false, outOfNetworkProvider: false, inNetworkFacility: false, insuranceApplied: false },
    denial: null,
    aiFlags: [],
    summary: reason,
    uncertainty: { unsure: true, reasons: [reason] },
  };
}
