import { DeleteEverything } from "./DeleteEverything";

export const metadata = { title: "Privacy | BillCheck" };

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold sm:text-3xl">Your privacy</h1>
      <div className="card space-y-3 text-slate-700">
        <p>Medical bills are personal. Here&apos;s exactly how we handle yours:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Encrypted.</strong> Your uploaded files and everything we read from them are encrypted before they&apos;re stored, and only your
            account can access them.
          </li>
          <li>
            <strong>Deleted after 30 days.</strong> Uploads and results are deleted automatically 30 days after you add them, unless you choose to keep
            the case.
          </li>
          <li>
            <strong>Not in our logs.</strong> Our system logs never include what&apos;s on your bill.
          </li>
          <li>
            <strong>Shared only to do the job.</strong> Your document is sent to our AI provider (Anthropic&apos;s Claude) to read it. Payments go
            through Stripe, which never sees your bill. Reminder emails never mention your bill&apos;s details.
          </li>
          <li>
            <strong>Never sold.</strong> We don&apos;t sell or share your information for advertising.
          </li>
        </ul>
      </div>
      <div className="card space-y-3">
        <h2 className="text-xl font-bold">Delete everything</h2>
        <p className="text-slate-700">This permanently deletes all your cases, uploads, letters and reminders right now. It can&apos;t be undone.</p>
        <DeleteEverything />
      </div>
    </div>
  );
}
