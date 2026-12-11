import { getUserStore } from "@/lib/session";
import { startLetter } from "@/lib/service";
import { fail, noSession, ok } from "@/lib/http";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const store = await getUserStore();
    if (!store) return noSession();
    const { type } = (await req.json()) as { type?: string };
    const letter = await startLetter(store, (await params).id, type);
    return ok({ id: letter.id }, 201);
  } catch (err) {
    return fail(err, "letter.create_failed");
  }
}
