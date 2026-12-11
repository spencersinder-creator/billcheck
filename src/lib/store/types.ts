import type { Analysis } from "../analysis/schema";
import type { CaseStatus, Intake, LetterType } from "../types";
import type { LetterDraft } from "../letters/templates";

export const RETENTION_DAYS = 30;

export interface CaseRecord {
  id: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  /** When the case and its upload are auto-deleted. null once the person saves the case. */
  expiresAt: string | null;
  saved: boolean;
  status: CaseStatus;
  intake: Intake;
  fileMime: string;
  title: string;
  analysis: Analysis | null;
  deadline: string | null;
  deadlineLabel: string | null;
  reminderAt: string | null;
  reminderEmail: string | null;
  notes: string;
}

export interface LetterRecord {
  id: string;
  caseId: string;
  userId: string;
  type: LetterType;
  draft: LetterDraft;
  paid: boolean;
  amountCents: number | null;
  stripeSessionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CasePatch = Partial<Pick<CaseRecord, "status" | "saved" | "title" | "analysis" | "deadline" | "deadlineLabel" | "reminderAt" | "reminderEmail" | "notes">>;

/** Per-user data access. Every method is scoped to the signed-in user. */
export interface UserStore {
  userId: string;
  createCase(input: { intake: Intake; mime: string; bytes: Buffer }): Promise<CaseRecord>;
  getCase(id: string): Promise<CaseRecord | null>;
  listCases(): Promise<CaseRecord[]>;
  updateCase(id: string, patch: CasePatch): Promise<CaseRecord | null>;
  deleteCase(id: string): Promise<void>;
  getFile(caseId: string): Promise<{ mime: string; bytes: Buffer } | null>;
  createLetter(caseId: string, type: LetterType, draft: LetterDraft): Promise<LetterRecord>;
  getLetter(id: string): Promise<LetterRecord | null>;
  listLetters(caseId: string): Promise<LetterRecord[]>;
  updateLetterDraft(id: string, draft: LetterDraft): Promise<LetterRecord | null>;
  setLetterCheckout(id: string, sessionId: string): Promise<void>;
  deleteEverything(): Promise<void>;
}

/** Background jobs (webhooks, cron). Never exposed to a browser request. */
export interface SystemStore {
  markLetterPaid(letterId: string, sessionId: string, amountCents: number): Promise<boolean>;
  purgeExpired(now: Date): Promise<number>;
  dueReminders(now: Date): Promise<CaseRecord[]>;
  clearReminder(caseId: string): Promise<void>;
}
