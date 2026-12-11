import { getSystemStore } from "@/lib/session";
import { cronAuthorized } from "@/lib/http";
import { sendDueReminders } from "@/lib/reminders";
import { log } from "@/lib/log";

export async function GET(req: Request) {
  if (!cronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const count = await sendDueReminders(getSystemStore());
  log.info("cron.reminders", { count });
  return Response.json({ sent: count });
}
