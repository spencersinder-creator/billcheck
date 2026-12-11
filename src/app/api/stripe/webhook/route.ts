import { getSystemStore } from "@/lib/session";
import { handleWebhook } from "@/lib/payments";
import { log } from "@/lib/log";

export async function POST(req: Request) {
  const raw = await req.text();
  try {
    const type = await handleWebhook(raw, req.headers.get("stripe-signature"), getSystemStore());
    return Response.json({ received: true, type });
  } catch (err) {
    log.error("stripe.webhook_rejected", err);
    return Response.json({ error: "Invalid webhook" }, { status: 400 });
  }
}
