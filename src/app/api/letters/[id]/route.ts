import { getUserStore } from "@/lib/session";
import { saveLetterBody } from "@/lib/service";
import { fail, noSession, ok } from "@/lib/http";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const store = await getUserStore();
    if (!store) return noSession();
    const { body } = (await req.json()) as { body?: unknown };
    await saveLetterBody(store, (await params).id, body);
    return ok({ saved: true });
  } catch (err) {
    return fail(err, "letter.save_failed");
  }
}
