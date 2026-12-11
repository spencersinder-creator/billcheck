import { Extraction } from "./schema";
import erVisit from "../../../samples/fixtures/er-visit.json";
import surpriseAnesthesia from "../../../samples/fixtures/surprise-anesthesia.json";
import mriDenial from "../../../samples/fixtures/mri-denial.json";
import { unreadable } from "./claude";

/**
 * Demo/test stand-in for Claude. Recognises the bundled sample bills by a
 * marker comment written at the end of each sample PDF/PNG, and returns
 * the hand-written extraction for that sample.
 */
export const SAMPLE_IDS = ["er-visit", "surprise-anesthesia", "mri-denial"] as const;
export type SampleId = (typeof SAMPLE_IDS)[number];

export function sampleMarker(id: SampleId): string {
  return `BCSAMPLE:${id}`;
}

export function loadFixture(id: SampleId): Extraction {
  const raw = { "er-visit": erVisit, "surprise-anesthesia": surpriseAnesthesia, "mri-denial": mriDenial }[id];
  return Extraction.parse(structuredClone(raw));
}

export function detectSample(bytes: Buffer): SampleId | null {
  const tail = bytes.subarray(Math.max(0, bytes.length - 4096)).toString("latin1");
  return SAMPLE_IDS.find((id) => tail.includes(sampleMarker(id))) ?? null;
}

export function extractMock(bytes: Buffer): Extraction {
  const id = detectSample(bytes);
  if (!id) {
    return unreadable(
      "BillCheck is running in demo mode, so it can only read the three sample bills. Add an ANTHROPIC_API_KEY to read real bills.",
    );
  }
  return loadFixture(id);
}
