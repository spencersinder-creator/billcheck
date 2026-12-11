import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { decryptBytes, decryptJson, encryptBytes, encryptJson } from "../crypto";
import { addDays } from "../deadlines";
import { requireEnv } from "../env";
import type { CasePatch, CaseRecord, LetterRecord, SystemStore, UserStore } from "./types";
import { RETENTION_DAYS } from "./types";

const BUCKET = "uploads";
type CaseRow = { id: string; user_id: string; enc: string; paid?: boolean };
type LetterRow = { id: string; enc: string; paid: boolean; amount_cents: number | null; stripe_session_id: string | null };

const fileKey = (userId: string, caseId: string) => `${userId}/${caseId}`;

function rowToLetter(r: LetterRow): LetterRecord {
  // Payment columns are authoritative (only the service role can set them).
  return { ...decryptJson<LetterRecord>(r.enc), paid: r.paid, amountCents: r.amount_cents, stripeSessionId: r.stripe_session_id };
}

/** Uses the signed-in user's Supabase client, so row-level security applies to every query. */
export class SupabaseUserStore implements UserStore {
  constructor(
    public userId: string,
    private sb: SupabaseClient,
  ) {}

  private caseColumns(rec: CaseRecord) {
    return {
      id: rec.id,
      user_id: rec.userId,
      updated_at: rec.updatedAt,
      expires_at: rec.expiresAt,
      saved: rec.saved,
      status: rec.status,
      reminder_at: rec.reminderAt,
      enc: encryptJson(rec),
    };
  }

  async createCase({ intake, mime, bytes }: { intake: CaseRecord["intake"]; mime: string; bytes: Buffer }) {
    const created = new Date();
    const rec: CaseRecord = {
      id: crypto.randomUUID(),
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
    const up = await this.sb.storage
      .from(BUCKET)
      .upload(fileKey(this.userId, rec.id), encryptBytes(bytes), { contentType: "application/octet-stream", upsert: false });
    if (up.error) throw up.error;
    const { error } = await this.sb.from("cases").insert({ ...this.caseColumns(rec), created_at: rec.createdAt });
    if (error) {
      await this.sb.storage.from(BUCKET).remove([fileKey(this.userId, rec.id)]);
      throw error;
    }
    return rec;
  }

  async getCase(id: string) {
    const { data } = await this.sb.from("cases").select("id,user_id,enc").eq("id", id).maybeSingle<CaseRow>();
    return data ? decryptJson<CaseRecord>(data.enc) : null;
  }

  async listCases() {
    const { data, error } = await this.sb.from("cases").select("id,user_id,enc").order("created_at", { ascending: false });
    if (error) throw error;
    return (data as CaseRow[]).map((r) => decryptJson<CaseRecord>(r.enc));
  }

  async updateCase(id: string, patch: CasePatch) {
    const cur = await this.getCase(id);
    if (!cur) return null;
    const rec: CaseRecord = { ...cur, ...patch, updatedAt: new Date().toISOString() };
    if (patch.saved === true) rec.expiresAt = null;
    if (patch.saved === false && !rec.expiresAt) rec.expiresAt = addDays(new Date(rec.createdAt), RETENTION_DAYS).toISOString();
    const { error } = await this.sb.from("cases").update(this.caseColumns(rec)).eq("id", id);
    if (error) throw error;
    return rec;
  }

  async deleteCase(id: string) {
    await this.sb.storage.from(BUCKET).remove([fileKey(this.userId, id)]);
    await this.sb.from("cases").delete().eq("id", id);
  }

  async getFile(caseId: string) {
    const c = await this.getCase(caseId);
    if (!c) return null;
    const { data, error } = await this.sb.storage.from(BUCKET).download(fileKey(this.userId, caseId));
    if (error || !data) return null;
    return { mime: c.fileMime, bytes: decryptBytes(Buffer.from(await data.arrayBuffer())) };
  }

  async createLetter(caseId: string, type: LetterRecord["type"], draft: LetterRecord["draft"]) {
    const now = new Date().toISOString();
    const rec: LetterRecord = {
      id: crypto.randomUUID(),
      caseId,
      userId: this.userId,
      type,
      draft,
      paid: false,
      amountCents: null,
      stripeSessionId: null,
      createdAt: now,
      updatedAt: now,
    };
    const { error } = await this.sb.from("letters").insert({ id: rec.id, case_id: caseId, user_id: this.userId, enc: encryptJson(rec) });
    if (error) throw error;
    return rec;
  }

  async getLetter(id: string) {
    const { data } = await this.sb.from("letters").select("id,enc,paid,amount_cents,stripe_session_id").eq("id", id).maybeSingle<LetterRow>();
    return data ? rowToLetter(data) : null;
  }

  async listLetters(caseId: string) {
    const { data, error } = await this.sb.from("letters").select("id,enc,paid,amount_cents,stripe_session_id").eq("case_id", caseId);
    if (error) throw error;
    return (data as LetterRow[]).map(rowToLetter);
  }

  async updateLetterDraft(id: string, draft: LetterRecord["draft"]) {
    const cur = await this.getLetter(id);
    if (!cur) return null;
    const rec = { ...cur, draft, updatedAt: new Date().toISOString() };
    const { error } = await this.sb.from("letters").update({ enc: encryptJson(rec), updated_at: rec.updatedAt }).eq("id", id);
    if (error) throw error;
    return rec;
  }

  async setLetterCheckout(id: string, sessionId: string) {
    await this.sb.from("letters").update({ stripe_session_id: sessionId }).eq("id", id);
  }

  async deleteEverything() {
    const { data: files } = await this.sb.storage.from(BUCKET).list(this.userId, { limit: 1000 });
    if (files?.length) await this.sb.storage.from(BUCKET).remove(files.map((f) => `${this.userId}/${f.name}`));
    await this.sb.from("cases").delete().eq("user_id", this.userId);
    // Remove the (anonymous) account itself too, when the server can.
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) await adminClient().auth.admin.deleteUser(this.userId);
  }
}

export function adminClient(): SupabaseClient {
  return createClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Service-role access for the Stripe webhook and cron jobs only. */
export class SupabaseSystemStore implements SystemStore {
  constructor(private sb: SupabaseClient = adminClient()) {}

  async markLetterPaid(letterId: string, sessionId: string, amountCents: number) {
    const { data, error } = await this.sb
      .from("letters")
      .update({ paid: true, amount_cents: amountCents, stripe_session_id: sessionId })
      .eq("id", letterId)
      .or(`stripe_session_id.is.null,stripe_session_id.eq.${sessionId}`)
      .select("id");
    return !error && (data?.length ?? 0) > 0;
  }

  async purgeExpired(now: Date) {
    const { data, error } = await this.sb.from("cases").select("id,user_id").lte("expires_at", now.toISOString()).limit(1000);
    if (error) throw error;
    const rows = data as { id: string; user_id: string }[];
    if (rows.length === 0) return 0;
    await this.sb.storage.from(BUCKET).remove(rows.map((r) => fileKey(r.user_id, r.id)));
    await this.sb.from("cases").delete().in("id", rows.map((r) => r.id));
    return rows.length;
  }

  async dueReminders(now: Date) {
    const { data, error } = await this.sb.from("cases").select("enc").lte("reminder_at", now.toISOString()).limit(500);
    if (error) throw error;
    return (data as { enc: string }[]).map((r) => decryptJson<CaseRecord>(r.enc)).filter((c) => !!c.reminderEmail);
  }

  async clearReminder(caseId: string) {
    const { data } = await this.sb.from("cases").select("enc").eq("id", caseId).maybeSingle<{ enc: string }>();
    if (!data) return;
    const rec = { ...decryptJson<CaseRecord>(data.enc), reminderAt: null };
    await this.sb.from("cases").update({ reminder_at: null, enc: encryptJson(rec) }).eq("id", caseId);
  }
}
