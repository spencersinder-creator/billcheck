import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { requireEnv } from "./env";

// AES-256-GCM. Layout: "BC1" | iv(12) | tag(16) | ciphertext
const MAGIC = Buffer.from("BC1");

function key(): Buffer {
  const k = Buffer.from(requireEnv("ENCRYPTION_KEY"), "base64");
  if (k.length !== 32) throw new Error("ENCRYPTION_KEY must be 32 bytes, base64 encoded");
  return k;
}

export function encryptBytes(plain: Uint8Array): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), ct]);
}

export function decryptBytes(blob: Uint8Array): Buffer {
  const b = Buffer.from(blob);
  if (!b.subarray(0, 3).equals(MAGIC)) throw new Error("Not an encrypted BillCheck blob");
  const iv = b.subarray(3, 15);
  const tag = b.subarray(15, 31);
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(b.subarray(31)), decipher.final()]);
}

export function encryptJson(value: unknown): string {
  return encryptBytes(Buffer.from(JSON.stringify(value), "utf8")).toString("base64");
}

export function decryptJson<T>(text: string): T {
  return JSON.parse(decryptBytes(Buffer.from(text, "base64")).toString("utf8")) as T;
}

export function sign(value: string): string {
  const mac = createHmac("sha256", requireEnv("SESSION_SECRET")).update(value).digest("base64url");
  return `${value}.${mac}`;
}

export function unsign(signed: string | undefined): string | null {
  if (!signed) return null;
  const i = signed.lastIndexOf(".");
  if (i < 0) return null;
  const value = signed.slice(0, i);
  const expected = Buffer.from(sign(value));
  const given = Buffer.from(signed);
  return expected.length === given.length && timingSafeEqual(expected, given) ? value : null;
}
