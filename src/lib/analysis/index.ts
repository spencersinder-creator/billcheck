import { isMock } from "../env";
import type { Intake } from "../types";
import { extractWithClaude, unreadable } from "./claude";
import { extractMock } from "./mock";
import { buildAnalysis } from "./rules";
import type { Analysis } from "./schema";
import { log } from "../log";

export async function analyzeDocument(file: { mime: string; data: Buffer }, intake: Intake): Promise<Analysis> {
  const started = Date.now();
  if (isMock() || !process.env.ANTHROPIC_API_KEY) {
    const a = buildAnalysis(extractMock(file.data), intake, "mock");
    log.info("analysis.done", { mode: "mock", flagCount: a.flags.length, ms: Date.now() - started });
    return a;
  }
  try {
    const x = await extractWithClaude([file], intake);
    const a = buildAnalysis(x, intake, "claude");
    log.info("analysis.done", { mode: "claude", flagCount: a.flags.length, ms: Date.now() - started });
    return a;
  } catch (err) {
    log.error("analysis.failed", err);
    return buildAnalysis(unreadable("Something went wrong while reading your document. Please try again in a minute."), intake, "claude");
  }
}
