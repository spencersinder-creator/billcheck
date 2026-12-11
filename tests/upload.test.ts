import { describe, expect, it } from "vitest";
import { sniffMime, validateUpload, MAX_UPLOAD_BYTES } from "@/lib/upload";
import { createCase, UserError } from "@/lib/service";
import { freshStores, intake, sample } from "./helpers";

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const heic = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypheic")]);

describe("upload validation", () => {
  it("accepts PDFs and common photo formats by their real content", () => {
    expect(sniffMime(sample("er-visit"))).toBe("application/pdf");
    expect(sniffMime(png)).toBe("image/png");
    expect(sniffMime(jpg)).toBe("image/jpeg");
    expect(validateUpload(jpg)).toEqual({ ok: true, mime: "image/jpeg" });
  });

  it("rejects files that are not PDFs or images, whatever their name", () => {
    const exe = Buffer.from("MZ\x90\x00 this is not a bill");
    const r = validateUpload(exe);
    expect(r.ok).toBe(false);
    expect(validateUpload(Buffer.from("<html><script>")).ok).toBe(false);
  });

  it("rejects empty and oversized files with a friendly message", () => {
    expect(validateUpload(Buffer.alloc(0))).toMatchObject({ ok: false, error: expect.stringMatching(/empty/) });
    const big = Buffer.concat([Buffer.from("%PDF-1.7"), Buffer.alloc(MAX_UPLOAD_BYTES)]);
    expect(validateUpload(big)).toMatchObject({ ok: false, error: expect.stringMatching(/10 MB/) });
  });

  it("asks for another format when an HEIC photo couldn't be converted in the browser", () => {
    expect(validateUpload(heic)).toMatchObject({ ok: false, error: expect.stringMatching(/iPhone/) });
  });

  it("creates a case with the intake answers and stores the file encrypted", async () => {
    const { user, db } = freshStores();
    const bytes = sample("er-visit");
    const c = await createCase(user, { bytes, intake: intake() });
    expect(c.status).toBe("new");
    expect(c.intake).toEqual(intake());
    const onDisk = (await import("node:fs")).readFileSync(db.filePath(c.id));
    expect(onDisk.includes(Buffer.from("%PDF"))).toBe(false);
    expect(onDisk.includes(Buffer.from("RRMC-00482913"))).toBe(false);
    expect((await user.getFile(c.id))!.bytes.equals(bytes)).toBe(true);
  });

  it("requires all three intake answers", async () => {
    const { user } = freshStores();
    await expect(createCase(user, { bytes: sample("er-visit"), intake: { state: "OH" } })).rejects.toBeInstanceOf(UserError);
    await expect(createCase(user, { bytes: sample("er-visit"), intake: { ...intake(), state: "ZZ" } })).rejects.toBeInstanceOf(UserError);
  });
});
