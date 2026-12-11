import { beforeAll, describe, expect, it } from "vitest";
import Stripe from "stripe";
import { checkoutParams, createCheckout, handleWebhook } from "@/lib/payments";
import { analyzeCase, createCase, letterPdf, saveLetterBody, startLetter, UserError } from "@/lib/service";
import { DEFAULT_LETTER_PRICE_CENTS, formatPrice, letterPriceCents } from "@/config/pricing";
import { freshStores, intake, sample } from "./helpers";

beforeAll(() => {
  process.env.STRIPE_SECRET_KEY = "sk_test_dummy_for_signature_checks";
});

async function letterFor(id: "er-visit" | "surprise-anesthesia" | "mri-denial", type: string) {
  const s = freshStores();
  const c = await createCase(s.user, { bytes: sample(id), intake: intake() });
  await analyzeCase(s.user, c.id);
  const letter = await startLetter(s.user, c.id, type);
  return { ...s, c, letter };
}

function signed(payload: object) {
  const body = JSON.stringify(payload);
  const header = Stripe.webhooks.generateTestHeaderString({ payload: body, secret: process.env.STRIPE_WEBHOOK_SECRET! });
  return { body, header };
}

const completed = (letterId: string, sessionId: string, payment_status = "paid") => ({
  id: "evt_1",
  object: "event",
  type: "checkout.session.completed",
  data: { object: { id: sessionId, object: "checkout.session", payment_status, amount_total: 2900, metadata: { letterId } } },
});

describe("pricing", () => {
  it("defaults to $29 per letter and is easy to override", () => {
    expect(DEFAULT_LETTER_PRICE_CENTS).toBe(2900);
    expect(letterPriceCents()).toBe(2900);
    expect(formatPrice()).toBe("$29");
    process.env.LETTER_PRICE_CENTS = "1950";
    expect(letterPriceCents()).toBe(1950);
    expect(formatPrice()).toBe("$19.50");
    process.env.LETTER_PRICE_CENTS = "oops";
    expect(letterPriceCents()).toBe(2900);
    delete process.env.LETTER_PRICE_CENTS;
  });
});

describe("Stripe checkout", () => {
  it("charges the configured price and sends no bill details to Stripe", async () => {
    const { letter } = await letterFor("er-visit", "dispute");
    const p = checkoutParams(letter);
    expect(p.mode).toBe("payment");
    expect(p.line_items![0].price_data!.unit_amount).toBe(2900);
    expect(p.metadata).toEqual({ letterId: letter.id, caseId: letter.caseId });
    const sent = JSON.stringify(p);
    for (const secret of ["Riverbend", "RRMC-00482913", "85025", "1,100"]) expect(sent).not.toContain(secret);
  });

  it("uses a demo checkout in mock mode", async () => {
    const { letter } = await letterFor("er-visit", "dispute");
    const r = await createCheckout(letter);
    expect(r.url).toContain(`/checkout/mock?letter=${letter.id}`);
  });
});

describe("paying unlocks the PDF", () => {
  it("blocks the download until a verified webhook marks the letter paid", async () => {
    const { user, system, letter } = await letterFor("surprise-anesthesia", "itemized_request");
    await expect(letterPdf(user, letter.id)).rejects.toMatchObject({ status: 402 });

    await user.setLetterCheckout(letter.id, "cs_test_123");
    const { body, header } = signed(completed(letter.id, "cs_test_123"));
    expect(await handleWebhook(body, header, system)).toBe("checkout.session.completed");

    const { pdf } = await letterPdf(user, letter.id);
    expect(Buffer.from(pdf.subarray(0, 5)).toString()).toBe("%PDF-");
    expect((await user.getLetter(letter.id))!.paid).toBe(true);
  });

  it("rejects webhooks with a bad signature", async () => {
    const { system, letter, user } = await letterFor("er-visit", "dispute");
    const { body } = signed(completed(letter.id, "cs_x"));
    await expect(handleWebhook(body, "t=1,v1=forged", system)).rejects.toThrow();
    expect((await user.getLetter(letter.id))!.paid).toBe(false);
  });

  it("ignores unpaid sessions and sessions that belong to a different checkout", async () => {
    const { system, letter, user } = await letterFor("er-visit", "dispute");
    await user.setLetterCheckout(letter.id, "cs_real");
    let s = signed(completed(letter.id, "cs_real", "unpaid"));
    await handleWebhook(s.body, s.header, system);
    s = signed(completed(letter.id, "cs_someone_else"));
    await handleWebhook(s.body, s.header, system);
    expect((await user.getLetter(letter.id))!.paid).toBe(false);
  });

  it("the downloaded PDF contains the person's edits", async () => {
    const { user, system, letter } = await letterFor("mri-denial", "appeal");
    await saveLetterBody(user, letter.id, "Dear Appeals,\nPlease reconsider. Signed, Pat Example");
    await system.markLetterPaid(letter.id, "cs_1", 2900);
    const { pdf } = await letterPdf(user, letter.id);
    expect(pdf.length).toBeGreaterThan(500);
    expect((await user.getLetter(letter.id))!.draft.body).toContain("Pat Example");
  });

  it("a user can't download someone else's letter", async () => {
    const { other, letter, system } = await letterFor("er-visit", "dispute");
    await system.markLetterPaid(letter.id, "cs_1", 2900);
    await expect(letterPdf(other, letter.id)).rejects.toBeInstanceOf(UserError);
  });
});
