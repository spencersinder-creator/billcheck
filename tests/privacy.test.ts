import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { decryptBytes, encryptBytes, encryptJson, decryptJson, sign, unsign } from "@/lib/crypto";
import { log, redact } from "@/lib/log";
import { analyzeCase, createCase, startLetter } from "@/lib/service";
import { addDays } from "@/lib/deadlines";
import { sendDueReminders, reminderEmail } from "@/lib/reminders";
import { freshStores, intake, sample } from "./helpers";

afterEach(() => vi.useRealTimers());

describe("encryption", () => {
  it("round-trips and uses a fresh IV every time", () => {
    const data = Buffer.from("Patient: Jordan Sample, balance $1,100");
    const a = encryptBytes(data);
    const b = encryptBytes(data);
    expect(a.equals(b)).toBe(false);
    expect(decryptBytes(a).equals(data)).toBe(true);
    expect(decryptJson(encryptJson({ x: 1 }))).toEqual({ x: 1 });
  });

  it("detects tampering", () => {
    const a = encryptBytes(Buffer.from("hello"));
    a[a.length - 1] ^= 1;
    expect(() => decryptBytes(a)).toThrow();
  });

  it("stores no bill contents in plain text anywhere in the database", async () => {
    const { user, db } = freshStores();
    const c = await createCase(user, { bytes: sample("er-visit"), intake: intake() });
    await analyzeCase(user, c.id);
    await startLetter(user, c.id, "dispute");
    const raw = readFileSync(path.join(db.dir, "db.json"), "utf8");
    for (const s of ["Riverbend", "RRMC-00482913", "85025", "CBC", "Blue Harbor"]) expect(raw).not.toContain(s);
  });

  it("session cookies can't be forged", () => {
    expect(unsign(sign("user-1"))).toBe("user-1");
    expect(unsign("user-2." + sign("user-1").split(".")[1])).toBeNull();
    expect(unsign("user-1")).toBeNull();
  });
});

describe("access control", () => {
  it("one person can never see, change or delete another person's case", async () => {
    const { user, other } = freshStores();
    const c = await createCase(user, { bytes: sample("er-visit"), intake: intake() });
    expect(await other.getCase(c.id)).toBeNull();
    expect(await other.getFile(c.id)).toBeNull();
    expect(await other.listCases()).toEqual([]);
    expect(await other.updateCase(c.id, { status: "resolved" })).toBeNull();
    await other.deleteCase(c.id);
    expect(await user.getCase(c.id)).not.toBeNull();
  });
});

describe("30-day auto-delete", () => {
  it("deletes unsaved cases and their files after 30 days, and keeps saved ones", async () => {
    const { user, system, db } = freshStores();
    const keep = await createCase(user, { bytes: sample("er-visit"), intake: intake() });
    const drop = await createCase(user, { bytes: sample("mri-denial"), intake: intake() });
    await startLetter(user, (await analyzeCase(user, drop.id))!.id, "appeal");
    await user.updateCase(keep.id, { saved: true });

    expect(await system.purgeExpired(addDays(new Date(), 29))).toBe(0);
    expect(await system.purgeExpired(addDays(new Date(), 31))).toBe(1);

    expect(await user.getCase(drop.id)).toBeNull();
    expect(await user.listLetters(drop.id)).toEqual([]);
    expect(db.listFiles()).toEqual([`${keep.id}.bin`]);
    expect(await user.getCase(keep.id)).not.toBeNull();
  });

  it("un-saving a case puts the 30-day clock back", async () => {
    const { user } = freshStores();
    const c = await createCase(user, { bytes: sample("er-visit"), intake: intake() });
    expect((await user.updateCase(c.id, { saved: true }))!.expiresAt).toBeNull();
    expect((await user.updateCase(c.id, { saved: false }))!.expiresAt).toBe(c.expiresAt);
  });
});

describe("delete everything", () => {
  it("removes every case, file and letter for that person only", async () => {
    const { user, other, db } = freshStores();
    const mine = await createCase(user, { bytes: sample("er-visit"), intake: intake() });
    await analyzeCase(user, mine.id);
    await startLetter(user, mine.id, "dispute");
    const theirs = await createCase(other, { bytes: sample("mri-denial"), intake: intake() });

    await user.deleteEverything();
    expect(await user.listCases()).toEqual([]);
    expect(await user.listLetters(mine.id)).toEqual([]);
    expect(db.listFiles()).toEqual([`${theirs.id}.bin`]);
    expect(await other.getCase(theirs.id)).not.toBeNull();
  });
});

describe("logging", () => {
  it("never logs bill contents, only allow-listed ids and counts", () => {
    expect(redact({ caseId: "abc-123", count: 2, text: "Riverbend 85025", providerName: "Riverbend", caseIdLong: "x" })).toEqual({ caseId: "abc-123", count: 2 });
    expect(redact({ caseId: "has spaces and $1,100" })).toEqual({});
  });

  it("the whole upload + analysis + letter flow writes nothing sensitive to the console", async () => {
    const lines: string[] = [];
    const spy = (...args: unknown[]) => lines.push(args.map(String).join(" "));
    const l = vi.spyOn(console, "log").mockImplementation(spy);
    const e = vi.spyOn(console, "error").mockImplementation(spy);
    const { user } = freshStores();
    const c = await createCase(user, { bytes: sample("er-visit"), intake: intake() });
    await analyzeCase(user, c.id);
    await startLetter(user, c.id, "dispute");
    log.error("test.error", new Error("Riverbend RRMC-00482913 leaked in message"));
    l.mockRestore();
    e.mockRestore();
    const out = lines.join("\n");
    expect(lines.length).toBeGreaterThan(2);
    for (const s of ["Riverbend", "RRMC-00482913", "85025", "1100", "Jordan"]) expect(out).not.toContain(s);
  });
});

describe("reminders", () => {
  it("sends due reminders once, and the email has no bill details", async () => {
    const { user, system } = freshStores();
    const c = await createCase(user, { bytes: sample("er-visit"), intake: intake() });
    await analyzeCase(user, c.id);
    await user.updateCase(c.id, { reminderAt: new Date(Date.now() - 1000).toISOString(), reminderEmail: "pat@example.com" });
    expect(await sendDueReminders(system)).toBe(1);
    expect(await sendDueReminders(system)).toBe(0);
    const msg = reminderEmail(c.id, "2027-01-01");
    for (const s of ["Riverbend", "85025", "1,100"]) expect(msg.text + msg.subject).not.toContain(s);
  });
});
