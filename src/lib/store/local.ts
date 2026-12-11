import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, readdirSync } from "node:fs";
import path from "node:path";
import { decryptBytes, decryptJson, encryptBytes, encryptJson } from "../crypto";
import { addDays } from "../deadlines";
import type { CasePatch, CaseRecord, LetterRecord, SystemStore, UserStore } from "./types";
import { RETENTION_DAYS } from "./types";

/**
 * File-based store for demo mode and tests. Same privacy rules as production:
 * uploads and bill contents are encrypted on disk, and every read is scoped
 * to the owner. Not for production (Vercel's filesystem is read-only).
 */
type Row<T> = { id: string; userId: string; enc: string; meta: T };
type CaseMeta = { expiresAt: string | null; reminderAt: string | null; createdAt: string };
type LetterMeta = { caseId: string; paid: boolean };
interface DB {
  cases: Row<CaseMeta>[];
  letters: Row<LetterMeta>[];
}

export class LocalDb {
  constructor(public dir: string = process.env.BILLCHECK_DATA_DIR || path.join(process.cwd(), ".data")) {
    mkdirSync(path.join(this.dir, "files"), { recursive: true });
  }
  private get file() {
    return path.join(this.dir, "db.json");
  }
  read(): DB {
    return existsSync(this.file) ? (JSON.parse(readFileSync(this.file, "utf8")) as DB) : { cases: [], letters: [] };
  }
  write(db: DB) {
    writeFileSync(this.file, JSON.stringify(db));
  }
  filePath(id: string) {
    return path.join(this.dir, "files", `${id}.bin`);
  }
  listFiles() {
    return readdirSync(path.join(this.dir, "files"));
  }
}

const now = () => new Date().toISOString();

export class LocalUserStore implements UserStore {
  constructor(
    public userId: string,
    private db = new LocalDb(),
  ) {}

  private loadCase(row: Row<CaseMeta>): CaseRecord {
    return decryptJson<CaseRecord>(row.enc);
  }
  private saveCase(db: DB, rec: CaseRecord) {
    const row: Row<CaseMeta> = {
      id: rec.id,
      userId: rec.userId,
      enc: encryptJson(rec),
      meta: { expiresAt: rec.expiresAt, reminderAt: rec.reminderAt, createdAt: rec.createdAt },
    };
    const i = db.cases.findIndex((c) => c.id === rec.id);
    if (i >= 0) db.cases[i] = row;
    else db.cases.push(row);
  }

  async createCase({ intake, mime, bytes }: { intake: CaseRecord["intake"]; mime: string; bytes: Buffer }) {
    const db = this.db.read();
    const created = new Date();
    const rec: CaseRecord = {
      id: randomUUID(),
      userId: this.userId,
      createdAt: created.toISOString(),
      updatedAt: created.toISOString(),
      expiresAt: addDays(created, RETENTION_DAYS).toISOString(),
      saved: false,
      status: "new",
      intake,
      fileMime: mime,
      title: "Medical bill",
      analysis: null,
      deadline: null,
      deadlineLabel: null,
      reminderAt: null,
      reminderEmail: null,
      notes: "",
    };
    writeFileSync(this.db.filePath(rec.id), encryptBytes(bytes));
    this.saveCase(db, rec);
    this.db.write(db);
    return rec;
  }

  async getCase(id: string) {
    const row = this.db.read().cases.find((c) => c.id === id && c.userId === this.userId);
    return row ? this.loadCase(row) : null;
  }

  async listCases() {
    return this.db
      .read()
      .cases.filter((c) => c.userId === this.userId)
      .map((r) => this.loadCase(r))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async updateCase(id: string, patch: CasePatch) {
    const db = this.db.read();
    const row = db.cases.find((c) => c.id === id && c.userId === this.userId);
    if (!row) return null;
    const rec = { ...this.loadCase(row), ...patch, updatedAt: now() };
    if (patch.saved === true) rec.expiresAt = null;
    if (patch.saved === false && !rec.expiresAt) rec.expiresAt = addDays(new Date(rec.createdAt), RETENTION_DAYS).toISOString();
    this.saveCase(db, rec);
    this.db.write(db);
    return rec;
  }

  async deleteCase(id: string) {
    const db = this.db.read();
    if (!db.cases.some((c) => c.id === id && c.userId === this.userId)) return;
    db.cases = db.cases.filter((c) => c.id !== id);
    db.letters = db.letters.filter((l) => l.meta.caseId !== id);
    rmSync(this.db.filePath(id), { force: true });
    this.db.write(db);
  }

  async getFile(caseId: string) {
    const c = await this.getCase(caseId);
    if (!c || !existsSync(this.db.filePath(caseId))) return null;
    return { mime: c.fileMime, bytes: decryptBytes(readFileSync(this.db.filePath(caseId))) };
  }

  async createLetter(caseId: string, type: LetterRecord["type"], draft: LetterRecord["draft"]) {
    if (!(await this.getCase(caseId))) throw new Error("Case not found");
    const db = this.db.read();
    const rec: LetterRecord = {
      id: randomUUID(),
      caseId,
      userId: this.userId,
      type,
      draft,
      paid: false,
      amountCents: null,
      stripeSessionId: null,
      createdAt: now(),
      updatedAt: now(),
    };
    db.letters.push({ id: rec.id, userId: this.userId, enc: encryptJson(rec), meta: { caseId, paid: false } });
    this.db.write(db);
    return rec;
  }

  async getLetter(id: string) {
    const row = this.db.read().letters.find((l) => l.id === id && l.userId === this.userId);
    return row ? decryptJson<LetterRecord>(row.enc) : null;
  }

  async listLetters(caseId: string) {
    return this.db
      .read()
      .letters.filter((l) => l.userId === this.userId && l.meta.caseId === caseId)
      .map((r) => decryptJson<LetterRecord>(r.enc));
  }

  private async mutateLetter(id: string, fn: (l: LetterRecord) => LetterRecord) {
    const db = this.db.read();
    const row = db.letters.find((l) => l.id === id && l.userId === this.userId);
    if (!row) return null;
    const rec = fn(decryptJson<LetterRecord>(row.enc));
    row.enc = encryptJson({ ...rec, updatedAt: now() });
    row.meta.paid = rec.paid;
    this.db.write(db);
    return rec;
  }

  async updateLetterDraft(id: string, draft: LetterRecord["draft"]) {
    return this.mutateLetter(id, (l) => ({ ...l, draft }));
  }

  async setLetterCheckout(id: string, sessionId: string) {
    await this.mutateLetter(id, (l) => ({ ...l, stripeSessionId: sessionId }));
  }

  async deleteEverything() {
    const db = this.db.read();
    for (const c of db.cases.filter((c) => c.userId === this.userId)) rmSync(this.db.filePath(c.id), { force: true });
    db.cases = db.cases.filter((c) => c.userId !== this.userId);
    db.letters = db.letters.filter((l) => l.userId !== this.userId);
    this.db.write(db);
  }
}

export class LocalSystemStore implements SystemStore {
  constructor(private db = new LocalDb()) {}

  async markLetterPaid(letterId: string, sessionId: string, amountCents: number) {
    const db = this.db.read();
    const row = db.letters.find((l) => l.id === letterId);
    if (!row) return false;
    const rec = decryptJson<LetterRecord>(row.enc);
    if (rec.stripeSessionId && rec.stripeSessionId !== sessionId) return false;
    row.enc = encryptJson({ ...rec, paid: true, amountCents, stripeSessionId: sessionId, updatedAt: now() });
    row.meta.paid = true;
    this.db.write(db);
    return true;
  }

  async purgeExpired(at: Date) {
    const db = this.db.read();
    const expired = db.cases.filter((c) => c.meta.expiresAt && new Date(c.meta.expiresAt) <= at);
    for (const c of expired) rmSync(this.db.filePath(c.id), { force: true });
    const ids = new Set(expired.map((c) => c.id));
    db.cases = db.cases.filter((c) => !ids.has(c.id));
    db.letters = db.letters.filter((l) => !ids.has(l.meta.caseId));
    this.db.write(db);
    return expired.length;
  }

  async dueReminders(at: Date) {
    return this.db
      .read()
      .cases.filter((c) => c.meta.reminderAt && new Date(c.meta.reminderAt) <= at)
      .map((r) => decryptJson<CaseRecord>(r.enc))
      .filter((c) => !!c.reminderEmail);
  }

  async clearReminder(caseId: string) {
    const db = this.db.read();
    const row = db.cases.find((c) => c.id === caseId);
    if (!row) return;
    const rec = decryptJson<CaseRecord>(row.enc);
    row.enc = encryptJson({ ...rec, reminderAt: null });
    row.meta.reminderAt = null;
    this.db.write(db);
  }
}
