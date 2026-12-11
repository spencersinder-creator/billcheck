import { describe, expect, it } from "vitest";
import { analyzeCase, createCase } from "@/lib/service";
import { buildAnalysis, findDuplicates, findUnbundling, mergeFlags, ruleFlags } from "@/lib/analysis/rules";
import { detectSample, extractMock, loadFixture } from "@/lib/analysis/mock";
import { Extraction } from "@/lib/analysis/schema";
import { freshStores, intake, sample } from "./helpers";

describe("sample bills", () => {
  it("all three fixtures are valid extractions and are recognised from the PDFs", () => {
    for (const id of ["er-visit", "surprise-anesthesia", "mri-denial"] as const) {
      expect(() => Extraction.parse(loadFixture(id))).not.toThrow();
      expect(detectSample(sample(id))).toBe(id);
    }
  });

  it("demo mode says plainly that it can't read unknown documents", () => {
    const x = extractMock(Buffer.from("%PDF-1.7 some other bill"));
    expect(x.readable).toBe(false);
    expect(x.uncertainty.unsure).toBe(true);
  });
});

describe("ER visit (itemized, with errors)", () => {
  const x = loadFixture("er-visit");
  const a = buildAnalysis(x, intake(), "mock");

  it("explains every line in plain English", () => {
    expect(a.extraction.lineItems).toHaveLength(10);
    for (const li of a.extraction.lineItems) expect(li.plainEnglish.length).toBeGreaterThan(10);
  });

  it("finds the duplicate blood count with high confidence and its dollar impact", () => {
    const dup = a.flags.find((f) => f.type === "duplicate_charge")!;
    expect(dup).toMatchObject({ source: "rule", confidence: "high", estimatedImpact: 186, lineItemIndexes: [1, 2] });
    // Claude's own duplicate flag for the same lines is merged away, not double counted.
    expect(a.flags.filter((f) => f.type === "duplicate_charge")).toHaveLength(1);
  });

  it("finds unbundled tests that are part of the metabolic panel", () => {
    const u = a.flags.find((f) => f.type === "unbundling")!;
    expect(u.lineItemIndexes).toEqual([3, 4, 5]);
    expect(u.estimatedImpact).toBe(122);
  });

  it("keeps Claude's upcoding and low-confidence flags, ranked by confidence", () => {
    expect(a.flags.map((f) => f.type)).toEqual(["duplicate_charge", "upcoding", "unbundling", "service_not_received"]);
    expect(a.flags.at(-1)!.confidence).toBe("low");
  });

  it("counts only medium/high flags toward possible savings", () => {
    expect(a.possibleSavings).toBe(186 + 122 + 600);
  });

  it("recommends a dispute letter and doesn't need the itemized request", () => {
    expect(a.recommendedLetters[0]).toBe("dispute");
    expect(a.recommendedLetters).not.toContain("itemized_request");
  });
});

describe("surprise anesthesia bill (not itemized)", () => {
  const a = buildAnalysis(loadFixture("surprise-anesthesia"), intake(), "mock");

  it("says the bill isn't itemized and generates an itemized bill request first", () => {
    expect(a.flags.some((f) => f.type === "not_itemized")).toBe(true);
    expect(a.recommendedLetters[0]).toBe("itemized_request");
  });

  it("flags possible No Surprises Act balance billing for employer plans", () => {
    const nsa = a.flags.filter((f) => f.type === "balance_billing");
    expect(nsa).toHaveLength(1);
    expect(nsa[0].source).toBe("rule");
    expect(a.possibleSavings).toBe(2350);
  });

  it("does not apply the No Surprises Act rule to people without insurance", () => {
    const flags = ruleFlags(loadFixture("surprise-anesthesia"), intake({ insuranceType: "none" }));
    expect(flags.some((f) => f.type === "balance_billing")).toBe(false);
  });
});

describe("MRI denial letter", () => {
  const a = buildAnalysis(loadFixture("mri-denial"), intake({ goal: "appeal" }), "mock");
  it("flags a commonly overturned denial and recommends an appeal", () => {
    expect(a.flags.map((f) => f.type)).toEqual(["denial_overturnable"]);
    expect(a.recommendedLetters).toEqual(["appeal"]);
    expect(a.flags[0].estimatedImpact).toBe(2150);
  });
});

describe("rules and safety", () => {
  const li = (code: string | null, amount: number, date = "01/01/2026") => ({ date, code, description: code ?? "item", quantity: 1, amount, plainEnglish: "x" });

  it("doesn't call different-day repeats duplicates", () => {
    expect(findDuplicates([li("85025", 100, "01/01/2026"), li("85025", 100, "01/02/2026")])).toHaveLength(0);
  });

  it("doesn't flag unbundling when the component is on a different day", () => {
    expect(findUnbundling([li("80053", 300, "01/01/2026"), li("82947", 50, "01/05/2026")])).toHaveLength(0);
  });

  it("drops AI flags that point at lines that don't exist and caps inflated estimates", () => {
    const x = { ...loadFixture("mri-denial"), aiFlags: [
      { type: "pricing_outlier" as const, title: "t", explanation: "e", lineItemIndexes: [7], confidence: "high" as const, estimatedImpact: 50 },
      { type: "pricing_outlier" as const, title: "t", explanation: "e", lineItemIndexes: [0], confidence: "medium" as const, estimatedImpact: 99999 },
    ] };
    const merged = mergeFlags(x, []);
    expect(merged).toHaveLength(1);
    expect(merged[0].estimatedImpact).toBe(2150);
  });

  it("when the AI is unsure, tells the person to call the provider or a patient advocate", () => {
    const x = { ...loadFixture("er-visit"), uncertainty: { unsure: true, reasons: ["Part of the page was cut off."] } };
    const a = buildAnalysis(x, intake(), "mock");
    expect(a.needsHuman).toBe(true);
    expect(a.nextSteps[0]).toMatch(/patient advocate/);
  });

  it("an unreadable document produces no flags or savings, only guidance", () => {
    const a = buildAnalysis(extractMock(Buffer.from("%PDF-unknown")), intake(), "mock");
    expect(a).toMatchObject({ flags: [], possibleSavings: 0, needsHuman: true });
  });
});

describe("analysis pipeline", () => {
  it("uploads a sample, analyses it, and sets the title and appeal deadline", async () => {
    const { user } = freshStores();
    const c = await createCase(user, { bytes: sample("mri-denial"), intake: intake({ goal: "appeal" }) });
    const done = await analyzeCase(user, c.id);
    expect(done!.status).toBe("analyzed");
    expect(done!.title).toBe("Insurance denial from Northgate Imaging Center");
    expect(done!.deadline).toBe("2027-04-18"); // 180 days after 2026-10-20 for employer plans
  });

  it("uses the Medicare 120-day window for Medicare members", async () => {
    const { user } = freshStores();
    const c = await createCase(user, { bytes: sample("mri-denial"), intake: intake({ insuranceType: "medicare", goal: "appeal" }) });
    expect((await analyzeCase(user, c.id))!.deadline).toBe("2027-02-17");
  });
});
