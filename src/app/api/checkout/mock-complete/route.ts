import { isMock } from "@/lib/env";
import { getSystemStore, getUserStore } from "@/lib/session";
import { fulfillSession } from "@/lib/payments";
import { letterPriceCents } from "@/config/pricing";
import { noSession, ok } from "@/lib/http";

/** Demo-mode stand-in for Stripe's checkout.session.completed webhook. Disabled outside mock mode. */
export async function POST(req: Request) {
  if (!isMock()) return ok({ error: "Not available" }, 404);
  const store = await getUserStore();
  if (!store) return noSession();
  const { letterId, sessionId } = (await req.json()) as { letterId: string; sessionId: string };
  const letter = await store.getLetter(letterId);
  if (!letter || letter.stripeSessionId !== sessionId) return ok({ error: "Not found" }, 404);
  await fulfillSession({ id: sessionId, payment_status: "paid", metadata: { letterId }, amount_total: letterPriceCents() }, getSystemStore());
  return ok({ url: `/letters/${letterId}?paid=1` });
}
