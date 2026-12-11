import { z } from "zod";
import { getUserStore } from "@/lib/session";
import { fail, noSession, ok } from "@/lib/http";
import { CaseStatus, LetterType } from "@/lib/types";
import { markSent, UserError } from "@/lib/service";

type Ctx = { params: Promise<{ id: string }> };

const Patch = z.object({
  status: CaseStatus.optional(),
  saved: z.boolean().optional(),
  notes: z.string().max(5000).optional(),
  reminderAt: z.string().datetime().nullable().optional(),
  reminderEmail: z.string().email().nullable().optional(),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  markSent: z.object({ letterType: LetterType, email: z.string().email().nullable() }).optional(),
});

export async function GET(_req: Request, { params }: Ctx) {
  const store = await getUserStore();
  if (!store) return noSession();
  const c = await store.getCase((await params).id);
  return c ? ok({ case: c }) : ok({ error: "Not found" }, 404);
}

export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const store = await getUserStore();
    if (!store) return noSession();
    const { id } = await params;
    const parsed = Patch.safeParse(await req.json());
    if (!parsed.success) throw new UserError("Please check the details and try again.");
    const { markSent: sent, ...patch } = parsed.data;
    if (sent) await markSent(store, id, sent.letterType, sent.email);
    const c = Object.keys(patch).length ? await store.updateCase(id, patch) : await store.getCase(id);
    return c ? ok({ case: c }) : ok({ error: "Not found" }, 404);
  } catch (err) {
    return fail(err, "case.update_failed");
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const store = await getUserStore();
  if (!store) return noSession();
  await store.deleteCase((await params).id);
  return ok({ deleted: true });
}
