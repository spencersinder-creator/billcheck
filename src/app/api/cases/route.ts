import { getUserStore } from "@/lib/session";
import { createCase } from "@/lib/service";
import { fail, ok, noSession } from "@/lib/http";
import { MAX_UPLOAD_BYTES } from "@/lib/upload";

export async function POST(req: Request) {
  try {
    const store = await getUserStore({ create: true });
    if (!store) return noSession();
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof Blob)) return ok({ error: "Please choose a file to upload." }, 400);
    if (file.size > MAX_UPLOAD_BYTES) return ok({ error: "That file is over 10 MB. Try a smaller photo or PDF." }, 413);
    const c = await createCase(store, {
      bytes: Buffer.from(await file.arrayBuffer()),
      intake: { state: form.get("state"), insuranceType: form.get("insuranceType"), goal: form.get("goal") },
    });
    return ok({ id: c.id }, 201);
  } catch (err) {
    return fail(err, "case.create_failed");
  }
}

export async function GET() {
  const store = await getUserStore();
  if (!store) return ok({ cases: [] });
  const cases = await store.listCases();
  return ok({
    cases: cases.map((c) => ({ id: c.id, title: c.title, status: c.status, deadline: c.deadline, saved: c.saved, expiresAt: c.expiresAt })),
  });
}
