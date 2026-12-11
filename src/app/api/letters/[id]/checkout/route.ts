import { getUserStore } from "@/lib/session";
import { createCheckout } from "@/lib/payments";
import { fail, noSession, ok } from "@/lib/http";
import { UserError } from "@/lib/service";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const store = await getUserStore();
    if (!store) return noSession();
    const letter = await store.getLetter((await params).id);
    if (!letter) throw new UserError("Letter not found.", 404);
    if (letter.paid) return ok({ url: `/letters/${letter.id}` });
    const session = await createCheckout(letter);
    await store.setLetterCheckout(letter.id, session.sessionId);
    return ok({ url: session.url });
  } catch (err) {
    return fail(err, "checkout.create_failed");
  }
}
