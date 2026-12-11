import type { Analysis, Extraction, Flag, LineItem } from "./schema";
import type { Intake, LetterType } from "../types";

/**
 * Deterministic checks that run on every bill, in addition to Claude's review.
 * These only use what is printed on the bill; they never invent codes or laws.
 */

// Lab panels and the individual tests they already include. Billing the panel
// AND a component on the same day is a classic unbundling pattern.
export const PANEL_COMPONENTS: Record<string, { name: string; components: string[] }> = {
  "80053": {
    name: "comprehensive metabolic panel",
    components: ["82040", "82247", "82310", "82374", "82435", "82565", "82947", "84075", "84132", "84155", "84295", "84450", "84460", "84520"],
  },
  "80048": {
    name: "basic metabolic panel",
    components: ["82310", "82374", "82435", "82565", "82947", "84132", "84295", "84520"],
  },
  "85025": {
    name: "complete blood count with differential",
    components: ["85027", "85004", "85007", "85009", "85014", "85018", "85041", "85048"],
  },
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const norm = (s: string | null) => (s ?? "").trim().toUpperCase();

function lineKey(li: LineItem): string {
  return [norm(li.date), norm(li.code) || norm(li.description), li.amount.toFixed(2)].join("|");
}

export function findDuplicates(items: LineItem[]): Flag[] {
  const groups = new Map<string, number[]>();
  items.forEach((li, i) => {
    if (li.amount <= 0) return;
    const k = lineKey(li);
    groups.set(k, [...(groups.get(k) ?? []), i]);
  });
  const flags: Flag[] = [];
  for (const idx of groups.values()) {
    if (idx.length < 2) continue;
    const li = items[idx[0]];
    flags.push({
      id: `dup-${idx.join("-")}`,
      type: "duplicate_charge",
      title: `Possible duplicate: ${li.description}`,
      explanation: `This charge appears ${idx.length} times on the same date for the same amount. Sometimes a test really is done twice, but this is one of the most common billing errors. Ask the provider to confirm or remove the extra charge.`,
      lineItemIndexes: idx,
      confidence: li.code ? "high" : "medium",
      estimatedImpact: round2(li.amount * (idx.length - 1)),
      source: "rule",
    });
  }
  return flags;
}

export function findUnbundling(items: LineItem[]): Flag[] {
  const flags: Flag[] = [];
  items.forEach((panel, pi) => {
    const def = panel.code ? PANEL_COMPONENTS[norm(panel.code)] : undefined;
    if (!def) return;
    const comps = items
      .map((li, i) => ({ li, i }))
      .filter(({ li, i }) => i !== pi && li.code && def.components.includes(norm(li.code)) && norm(li.date) === norm(panel.date));
    if (comps.length === 0) return;
    flags.push({
      id: `unbundle-${pi}`,
      type: "unbundling",
      title: `Test billed separately that's already part of a ${def.name}`,
      explanation: `A ${def.name} (code ${panel.code}) already includes ${comps
        .map(({ li }) => `${li.description} (${li.code})`)
        .join(", ")}. Billing them separately on the same day is called "unbundling" and is usually not allowed.`,
      lineItemIndexes: [pi, ...comps.map((c) => c.i)],
      confidence: "medium",
      estimatedImpact: round2(comps.reduce((s, c) => s + c.li.amount, 0)),
      source: "rule",
    });
  });
  return flags;
}

export function ruleFlags(x: Extraction, intake: Intake): Flag[] {
  const flags: Flag[] = [...findDuplicates(x.lineItems), ...findUnbundling(x.lineItems)];
  const isBill = x.documentType === "itemized_bill" || x.documentType === "summary_bill";
  const owes = x.totals.patientOwes ?? 0;

  if (isBill && !x.isItemized) {
    flags.push({
      id: "not-itemized",
      type: "not_itemized",
      title: "This bill isn't itemized",
      explanation:
        "This bill shows totals but not each individual service. Errors hide in the details, so the best first step is to ask for an itemized bill. You have the right to request it, and it's free.",
      lineItemIndexes: [],
      confidence: "high",
      estimatedImpact: null,
      source: "rule",
    });
  }

  if (isBill && intake.insuranceType !== "none" && !x.context.insuranceApplied && !x.totals.insurancePaid && !x.totals.adjustments && owes > 0) {
    flags.push({
      id: "no-insurance-applied",
      type: "missing_insurance_adjustment",
      title: "Your insurance may not have been applied",
      explanation:
        "You told us you have insurance, but this bill doesn't show any insurance payment or discount. The provider may not have billed your plan yet, or billed the wrong plan. Call the billing office and ask them to submit it to your insurance before you pay.",
      lineItemIndexes: [],
      confidence: "medium",
      estimatedImpact: null,
      source: "rule",
    });
  }

  if (
    isBill &&
    (intake.insuranceType === "employer" || intake.insuranceType === "aca") &&
    x.context.outOfNetworkProvider &&
    (x.context.emergency || x.context.inNetworkFacility) &&
    owes > 0
  ) {
    flags.push({
      id: "nsa-balance-bill",
      type: "balance_billing",
      title: "This may be a surprise bill the No Surprises Act protects you from",
      explanation: x.context.emergency
        ? "For emergency care, the federal No Surprises Act generally limits what an out-of-network provider can bill you to your normal in-network cost-sharing. If this bill asks for more than that, you may not owe the difference."
        : "When you get care at an in-network hospital or facility, the federal No Surprises Act generally stops out-of-network doctors there (like anesthesiologists) from billing you more than your in-network cost-sharing, unless you signed a valid consent form in advance.",
      lineItemIndexes: [],
      confidence: "medium",
      estimatedImpact: round2(owes),
      source: "rule",
    });
  }

  if (x.denial && ["medical_necessity", "prior_authorization", "coding_error", "missing_info"].includes(x.denial.category)) {
    const label: Record<string, string> = {
      medical_necessity: "\"not medically necessary\"",
      prior_authorization: "missing prior authorization",
      coding_error: "a coding or billing error",
      missing_info: "missing information",
    };
    flags.push({
      id: "denial-overturnable",
      type: "denial_overturnable",
      title: "This kind of denial is often overturned on appeal",
      explanation: `Denials for ${label[x.denial.category]} are among the most commonly reversed, especially with a supporting letter from your doctor. An appeal is worth trying, though no result is guaranteed.`,
      lineItemIndexes: [],
      confidence: "medium",
      estimatedImpact: x.denial.deniedAmount ?? x.totals.patientOwes ?? null,
      source: "rule",
    });
  }
  return flags;
}

function overlaps(a: Flag, b: { type: string; lineItemIndexes: number[] }) {
  if (a.type !== b.type) return false;
  if (a.lineItemIndexes.length === 0 || b.lineItemIndexes.length === 0) return true;
  return a.lineItemIndexes.some((i) => b.lineItemIndexes.includes(i));
}

/** Combines rule flags with Claude's flags, dropping invalid or overlapping AI flags. */
export function mergeFlags(x: Extraction, rules: Flag[]): Flag[] {
  const n = x.lineItems.length;
  const ai: Flag[] = x.aiFlags
    .filter((f) => f.lineItemIndexes.every((i) => Number.isInteger(i) && i >= 0 && i < n))
    .filter((f) => !rules.some((r) => overlaps(r, f)))
    .map((f, i) => {
      // An AI estimate can never exceed the charges it points at (or the bill total).
      const cap = f.lineItemIndexes.length
        ? f.lineItemIndexes.reduce((s, idx) => s + x.lineItems[idx].amount, 0)
        : (x.totals.patientOwes ?? x.totals.billed ?? 0);
      const impact = f.estimatedImpact === null ? null : round2(Math.max(0, Math.min(f.estimatedImpact, cap)));
      return { ...f, id: `ai-${i}`, estimatedImpact: impact, source: "ai" as const };
    });
  const order = { high: 0, medium: 1, low: 2 };
  return [...rules, ...ai].sort((a, b) => order[a.confidence] - order[b.confidence] || (b.estimatedImpact ?? 0) - (a.estimatedImpact ?? 0));
}

/** Only medium/high confidence flags count toward "possible savings", capped at what the person owes. */
export function possibleSavings(x: Extraction, flags: Flag[]): number {
  const sum = flags.filter((f) => f.confidence !== "low").reduce((s, f) => s + (f.estimatedImpact ?? 0), 0);
  const cap = x.totals.patientOwes ?? x.totals.billed ?? sum;
  return round2(Math.min(sum, cap));
}

export function recommendLetters(x: Extraction, flags: Flag[], intake: Intake): LetterType[] {
  const out: LetterType[] = [];
  if (flags.some((f) => f.type === "not_itemized")) out.push("itemized_request");
  if (x.denial || intake.goal === "appeal") {
    if (intake.insuranceType !== "none") out.push("appeal");
  }
  const disputable = flags.some((f) => f.type !== "not_itemized" && f.type !== "denial_overturnable");
  if (disputable) out.push("dispute");
  if (x.documentType !== "denial_letter" && (intake.goal === "lower" || intake.insuranceType === "none" || intake.insuranceType === "medicaid")) {
    out.push("financial_assistance");
  }
  if (out.length === 0) out.push(x.denial ? "appeal" : "dispute");
  return [...new Set(out)];
}

export function nextSteps(x: Extraction, flags: Flag[], intake: Intake, needsHuman: boolean): string[] {
  const steps: string[] = [];
  steps.push("Don't pay the disputed amount yet. Ask the billing office to put your account on hold while it's reviewed, so it isn't sent to collections.");
  if (flags.some((f) => f.type === "not_itemized")) steps.push("Request an itemized bill (we've drafted the letter). Once you get it, upload it here for a full review.");
  if (flags.some((f) => f.type === "missing_insurance_adjustment")) steps.push("Call the billing office and confirm they have your current insurance information.");
  if (x.denial) steps.push("Ask your doctor's office for a letter of medical necessity and copies of your records to include with your appeal.");
  if (flags.some((f) => f.type === "balance_billing"))
    steps.push("You can also contact the federal No Surprises Help Desk at 1-800-985-3059 if a provider won't correct a surprise bill.");
  if (intake.insuranceType === "none" || intake.goal === "lower")
    steps.push("Ask whether you qualify for financial assistance (charity care). Nonprofit hospitals are required to have a financial assistance policy.");
  steps.push("Keep notes of every call: the date, who you spoke with, and what they said. Your tracker can remind you to follow up.");
  if (needsHuman) steps.unshift("We weren't fully sure about parts of this document. Consider calling the provider's billing office or a patient advocate to double-check.");
  return steps;
}

export function buildAnalysis(x: Extraction, intake: Intake, mode: Analysis["mode"]): Analysis {
  if (!x.readable) {
    return {
      extraction: x,
      flags: [],
      possibleSavings: 0,
      recommendedLetters: [],
      nextSteps: [
        "We couldn't read this document clearly. Try a sharper photo in good light, with the whole page in frame, or upload the PDF if you have one.",
        "You can also call the provider's billing office or a patient advocate for help understanding it.",
      ],
      needsHuman: true,
      analyzedAt: new Date().toISOString(),
      mode,
    };
  }
  const flags = mergeFlags(x, ruleFlags(x, intake));
  const needsHuman = x.uncertainty.unsure || (flags.length > 0 && flags.every((f) => f.confidence === "low"));
  return {
    extraction: x,
    flags,
    possibleSavings: possibleSavings(x, flags),
    recommendedLetters: recommendLetters(x, flags, intake),
    nextSteps: nextSteps(x, flags, intake, needsHuman),
    needsHuman,
    analyzedAt: new Date().toISOString(),
    mode,
  };
}
