import { describe, expect, it } from "vitest";
import { buildAnalysis } from "@/lib/analysis/rules";
import { loadFixture } from "@/lib/analysis/mock";
import { draftLetter } from "@/lib/letters/templates";
import { intake } from "./helpers";

describe("letter generator", () => {
  it("dispute letter lists the flagged charges and asks for a collections hold", () => {
    const a = buildAnalysis(loadFixture("er-visit"), intake(), "mock");
    const l = draftLetter("dispute", a, intake());
    expect(l.body).toContain("CBC W/AUTO DIFF (code 85025)");
    expect(l.body).toContain("Account number: RRMC-00482913");
    expect(l.body).toMatch(/do not send it to collections/);
    expect(l.checklist.length).toBeGreaterThan(1);
    expect(l.sendTo.address).toContain("Columbus, OH");
  });

  it("itemized request is generated for a summary bill", () => {
    const a = buildAnalysis(loadFixture("surprise-anesthesia"), intake(), "mock");
    const l = draftLetter("itemized_request", a, intake());
    expect(l.body).toMatch(/itemized/);
    expect(l.body).toContain("$2,350.00");
  });

  it("appeal letter quotes the denial reason, and uses Medicare's form for Medicare", () => {
    const a = buildAnalysis(loadFixture("mri-denial"), intake(), "mock");
    const employer = draftLetter("appeal", a, intake());
    expect(employer.body).toContain("conservative therapy");
    expect(employer.body).toContain("C2026-118-40733");
    const medicare = draftLetter("appeal", a, intake({ insuranceType: "medicare" }));
    expect(medicare.subject).toMatch(/redetermination/i);
    expect(medicare.checklist.join(" ")).toContain("CMS-20027");
  });

  it("only cites a small, fixed set of real laws", () => {
    const a = buildAnalysis(loadFixture("surprise-anesthesia"), intake(), "mock");
    const all = (["itemized_request", "dispute", "appeal", "financial_assistance"] as const).map((t) => draftLetter(t, a, intake()).body).join("\n");
    const citations = all.match(/\d+ (?:CFR|U\.S\.C\.) [\d.]+/g) ?? [];
    expect(new Set(citations)).toEqual(new Set(["45 CFR 164.524"]));
    expect(all).toContain("No Surprises Act");
  });
});
