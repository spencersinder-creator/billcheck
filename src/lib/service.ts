import { Intake, LetterType, type Intake as IntakeT } from "./types";
import { validateUpload } from "./upload";
import { analyzeDocument } from "./analysis";
import { computeDeadline, followUpDate } from "./deadlines";
import { draftLetter, type LetterDraft } from "./letters/templates";
import { letterToPdf } from "./letters/pdf";
import { log } from "./log";
import type { UserStore } from "./store/types";

/** Business logic shared by the API routes. Each function takes the per-user store, so tests can call it directly. */

export class UserError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const TITLES: Record<string, string> = {
  itemized_bill: "Itemized medical bill",
  summary_bill: "Medical bill",
  eob: "Explanation of Benefits",
  denial_letter: "Insurance denial",
  other: "Medical document",
};

export async function createCase(store: UserStore, input: { bytes: Buffer; intake: unknown }) {
  const intake = Intake.safeParse(input.intake);
  if (!intake.success) throw new UserError("Please answer the three short questions before continuing.");
  const check = validateUpload(input.bytes);
  if (!check.ok) throw new UserError(check.error);
  const c = await store.createCase({ intake: intake.data, mime: check.mime, bytes: input.bytes });
  log.info("case.created", { caseId: c.id, mime: check.mime, bytes: input.bytes.length });
  return c;
}

export async function analyzeCase(store: UserStore, caseId: string) {
  const c = await store.getCase(caseId);
  if (!c) throw new UserError("We couldn't find that case.", 404);
  const file = await store.getFile(caseId);
  if (!file) throw new UserError("The uploaded file is no longer available. It may have been deleted.", 410);
  const analysis = await analyzeDocument({ mime: file.mime, data: file.bytes }, c.intake);
  const x = analysis.extraction;
  const deadline = computeDeadline({ insurance: c.intake.insuranceType, denialDate: x.denialDate, hasDenial: !!x.denial });
  const who = x.providerName || x.insurerName;
  return store.updateCase(caseId, {
    analysis,
    status: "analyzed",
    title: `${TITLES[x.documentType] ?? "Medical bill"}${who ? ` from ${who}` : ""}`,
    deadline: deadline.date,
    deadlineLabel: deadline.label,
  });
}

export async function startLetter(store: UserStore, caseId: string, type: unknown) {
  const t = LetterType.safeParse(type);
  if (!t.success) throw new UserError("Unknown letter type.");
  const c = await store.getCase(caseId);
  if (!c?.analysis) throw new UserError("Please review the bill before writing a letter.", 409);
  const existing = (await store.listLetters(caseId)).find((l) => l.type === t.data);
  if (existing) return existing;
  const letter = await store.createLetter(caseId, t.data, draftLetter(t.data, c.analysis, c.intake as IntakeT));
  await store.updateCase(caseId, {
    status: c.status === "analyzed" || c.status === "new" ? "letter_ready" : c.status,
    reminderAt: c.reminderAt ?? null,
  });
  log.info("letter.created", { caseId, letterId: letter.id, letterType: t.data });
  return letter;
}

export async function saveLetterBody(store: UserStore, letterId: string, body: unknown) {
  if (typeof body !== "string" || body.length > 20000) throw new UserError("The letter is too long.");
  const l = await store.getLetter(letterId);
  if (!l) throw new UserError("Letter not found.", 404);
  const draft: LetterDraft = { ...l.draft, body };
  return store.updateLetterDraft(letterId, draft);
}

/** PDFs unlock only after payment. */
export async function letterPdf(store: UserStore, letterId: string) {
  const l = await store.getLetter(letterId);
  if (!l) throw new UserError("Letter not found.", 404);
  if (!l.paid) throw new UserError("Please complete payment to download this letter.", 402);
  return { letter: l, pdf: await letterToPdf(l.draft.body) };
}

export async function markSent(store: UserStore, caseId: string, letterType: LetterType, email: string | null) {
  return store.updateCase(caseId, {
    status: "sent",
    reminderAt: email ? new Date(followUpDate(letterType) + "T15:00:00Z").toISOString() : null,
    reminderEmail: email,
  });
}
