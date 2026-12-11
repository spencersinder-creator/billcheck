import { getSystemStore } from "@/lib/session";
import { cronAuthorized } from "@/lib/http";
import { log } from "@/lib/log";

/** Daily: deletes unsaved cases (and their uploads and letters) older than 30 days. */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const count = await getSystemStore().purgeExpired(new Date());
  log.info("cron.purge", { count });
  return Response.json({ purged: count });
}
