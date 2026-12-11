import Stripe from "stripe";
import { CURRENCY, letterPriceCents } from "@/config/pricing";
import { isMock, requireEnv, siteUrl } from "./env";
import { LETTER_LABELS } from "./types";
import type { LetterRecord, SystemStore } from "./store/types";
import { log } from "./log";

let stripeClient: Stripe | null = null;
export function stripe(): Stripe {
  stripeClient ??= new Stripe(requireEnv("STRIPE_SECRET_KEY"));
  return stripeClient;
}

export interface CheckoutResult {
  url: string;
  sessionId: string;
}

/** Builds the Stripe Checkout parameters. Kept separate so tests can check the price. */
export function checkoutParams(letter: LetterRecord): Stripe.Checkout.SessionCreateParams {
  return {
    mode: "payment",
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: CURRENCY,
          unit_amount: letterPriceCents(),
          // Generic product name only: no bill details are sent to Stripe.
          product_data: { name: `BillCheck letter: ${LETTER_LABELS[letter.type]}` },
        },
      },
    ],
    client_reference_id: letter.id,
    metadata: { letterId: letter.id, caseId: letter.caseId },
    success_url: `${siteUrl()}/letters/${letter.id}?paid=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${siteUrl()}/letters/${letter.id}?canceled=1`,
  };
}

export async function createCheckout(letter: LetterRecord): Promise<CheckoutResult> {
  if (isMock()) {
    const sessionId = `cs_mock_${letter.id}`;
    return { sessionId, url: `${siteUrl()}/checkout/mock?letter=${letter.id}&session_id=${sessionId}` };
  }
  const session = await stripe().checkout.sessions.create(checkoutParams(letter));
  return { sessionId: session.id, url: session.url! };
}

/** Marks a letter paid from a completed Checkout Session. Used by the webhook and by the success redirect. */
export async function fulfillSession(session: Pick<Stripe.Checkout.Session, "id" | "payment_status" | "metadata" | "amount_total">, system: SystemStore) {
  const letterId = session.metadata?.letterId;
  if (!letterId || session.payment_status !== "paid") return false;
  const ok = await system.markLetterPaid(letterId, session.id, session.amount_total ?? letterPriceCents());
  log.info("payment.fulfilled", { letterId, status: ok ? "paid" : "skipped" });
  return ok;
}

export async function handleWebhook(rawBody: string, signature: string | null, system: SystemStore) {
  const event = stripe().webhooks.constructEvent(rawBody, signature ?? "", requireEnv("STRIPE_WEBHOOK_SECRET"));
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    await fulfillSession(event.data.object as Stripe.Checkout.Session, system);
  }
  return event.type;
}

/** Verifies a session on the success redirect, so the letter unlocks even if the webhook is slow. */
export async function verifySession(sessionId: string, letterId: string, system: SystemStore) {
  if (isMock()) return false;
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.metadata?.letterId !== letterId) return false;
  return fulfillSession(session, system);
}
