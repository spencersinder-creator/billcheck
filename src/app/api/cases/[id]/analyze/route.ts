import { getUserStore } from "@/lib/session";
import { analyzeCase } from "@/lib/service";
import { fail, noSession, ok } from "@/lib/http";

export const maxDuration = 300;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const store = await getUserStore();
    if (!store) return noSession();
    const c = await analyzeCase(store, (await params).id);
    return ok({ id: c?.id, flagCount: c?.analysis?.flags.length ?? 0 });
  } catch (err) {
    return fail(err, "case.analyze_failed");
  }
}
