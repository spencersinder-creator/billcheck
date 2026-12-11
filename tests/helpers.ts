import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { LocalDb, LocalSystemStore, LocalUserStore } from "@/lib/store/local";
import type { Intake } from "@/lib/types";

export function sample(id: "er-visit" | "surprise-anesthesia" | "mri-denial"): Buffer {
  return readFileSync(path.join(process.cwd(), "public", "samples", `${id}.pdf`));
}

export function freshStores(userId = "user-a") {
  const db = new LocalDb(mkdtempSync(path.join(tmpdir(), "billcheck-test-")));
  return { db, user: new LocalUserStore(userId, db), system: new LocalSystemStore(db), other: new LocalUserStore("user-b", db) };
}

export const intake = (over: Partial<Intake> = {}): Intake => ({ state: "OH", insuranceType: "employer", goal: "errors", ...over });
