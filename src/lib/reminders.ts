import { Resend } from "resend";
import { isMock, siteUrl } from "./env";
import { log } from "./log";
import type { SystemStore } from "./store/types";

/**
 * Sends follow-up reminders. Emails contain no bill details, only a nudge
 * and a link back to the tracker (health info stays on the site).
 */
export function reminderEmail(caseId: string, deadline: string | null) {
  return {
    subject: "Reminder: follow up on your medical bill",
    text: [
      "Hi,",
      "",
      "This is the reminder you asked BillCheck to send you. It's a good time to follow up on your medical bill case.",
      deadline ? `Estimated deadline: ${deadline}. Please check your letters for the exact date.` : "",
      "",
      `Open your tracker: ${siteUrl()}/tracker#${caseId}`,
      "",
      "Tip: when you call, write down the date, the name of the person you spoke with, and what they said.",
      "",
      "BillCheck is not legal or medical advice. You can turn off reminders or delete your data at any time on the site.",
    ]
      .filter((l) => l !== null)
      .join("\n"),
  };
}

export async function sendDueReminders(system: SystemStore, now = new Date()) {
  const due = await system.dueReminders(now);
  const resend = !isMock() && process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
  let sent = 0;
  for (const c of due) {
    const msg = reminderEmail(c.id, c.deadline);
    if (resend) {
      const { error } = await resend.emails.send({
        from: process.env.REMINDER_FROM_EMAIL || "BillCheck <reminders@example.com>",
        to: c.reminderEmail!,
        subject: msg.subject,
        text: msg.text,
      });
      if (error) {
        log.error("reminder.failed", error, { caseId: c.id });
        continue;
      }
    } else {
      log.info("reminder.mock_sent", { caseId: c.id });
    }
    await system.clearReminder(c.id);
    sent++;
  }
  return sent;
}
