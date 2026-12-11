import { cookies } from "next/headers";
import { getUserStore, MOCK_COOKIE } from "@/lib/session";
import { ok } from "@/lib/http";
import { log } from "@/lib/log";

/** One-click "delete everything": all cases, uploads, letters, and the anonymous account. */
export async function DELETE() {
  const store = await getUserStore();
  if (store) {
    await store.deleteEverything();
    log.info("user.deleted_everything", {});
  }
  const jar = await cookies();
  for (const c of jar.getAll()) if (c.name === MOCK_COOKIE || c.name.startsWith("sb-")) jar.delete(c.name);
  return ok({ deleted: true });
}
