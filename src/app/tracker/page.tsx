import Link from "next/link";
import { getUserStore } from "@/lib/session";
import { STATUS_LABELS, LETTER_LABELS } from "@/lib/types";
import { usd, fmtDate } from "@/components/money";
import { CaseControls } from "./TrackerClient";

export const metadata = { title: "My cases | BillCheck", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function daysUntil(date: string) {
  return Math.ceil((new Date(date + "T23:59:59Z").getTime() - Date.now()) / 86_400_000);
}

export default async function TrackerPage() {
  const store = await getUserStore();
  const cases = store ? await store.listCases() : [];
  const letters = store ? Object.fromEntries(await Promise.all(cases.map(async (c) => [c.id, await store.listLetters(c.id)] as const))) : {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">My cases</h1>
          <p className="text-slate-700">Keep track of each bill, what you&apos;ve sent, and when to follow up.</p>
        </div>
        <Link href="/start" className="btn-primary">
          + Add a bill
        </Link>
      </div>

      {cases.length === 0 && (
        <div className="card space-y-2 text-center">
          <p className="text-lg font-semibold">No cases yet</p>
          <p className="text-slate-700">Upload a bill to get started. It only takes a couple of minutes.</p>
        </div>
      )}

      {cases.map((c) => {
        const days = c.deadline ? daysUntil(c.deadline) : null;
        return (
          <article key={c.id} id={c.id} className="card space-y-3" data-testid="tracker-case">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">
                  <Link href={`/cases/${c.id}`} className="hover:underline">
                    {c.title}
                  </Link>
                </h2>
                <p className="text-sm text-slate-500">Added {fmtDate(c.createdAt)}</p>
              </div>
              <span className="rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700">{STATUS_LABELS[c.status]}</span>
            </div>
            <div className="grid gap-2 text-slate-700 sm:grid-cols-3">
              <p>
                <span className="text-slate-500">Possible savings:</span> {c.analysis?.possibleSavings ? usd(c.analysis.possibleSavings) : "—"}
              </p>
              <p className={days !== null && days <= 14 ? "font-semibold text-red-700" : ""}>
                <span className="font-normal text-slate-500">Deadline:</span>{" "}
                {c.deadline ? `${fmtDate(c.deadline)} (${days! >= 0 ? `${days} days left` : "passed"})` : "None"}
              </p>
              <p>
                <span className="text-slate-500">Reminder:</span> {c.reminderAt ? fmtDate(c.reminderAt) : "Off"}
              </p>
            </div>
            {letters[c.id]?.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {letters[c.id].map((l) => (
                  <li key={l.id}>
                    <Link href={`/letters/${l.id}`} className="inline-block rounded-lg bg-slate-100 px-3 py-1 text-sm hover:bg-slate-200">
                      {LETTER_LABELS[l.type]} {l.paid ? "✓" : "(draft)"}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {!c.saved && c.expiresAt && <p className="text-sm text-slate-500">Auto-deletes on {fmtDate(c.expiresAt)} unless you keep it.</p>}
            <CaseControls id={c.id} status={c.status} saved={c.saved} reminderAt={c.reminderAt} reminderEmail={c.reminderEmail} />
          </article>
        );
      })}
    </div>
  );
}
