import { notFound } from "next/navigation";
import Link from "next/link";
import { getUserStore } from "@/lib/session";
import { LETTER_LABELS, type LetterType } from "@/lib/types";
import { formatPrice } from "@/config/pricing";
import { Disclaimer } from "@/components/Disclaimer";
import { usd, fmtDate } from "@/components/money";
import { LetterButton, SaveCaseToggle } from "./CaseClient";
import type { Flag } from "@/lib/analysis/schema";

export const metadata = { title: "Your results | BillCheck", robots: { index: false, follow: false } };

const CONF: Record<Flag["confidence"], { label: string; cls: string }> = {
  high: { label: "Likely problem", cls: "bg-red-100 text-red-800" },
  medium: { label: "Worth asking about", cls: "bg-amber-100 text-amber-900" },
  low: { label: "Possible, less sure", cls: "bg-slate-100 text-slate-700" },
};

const LETTER_WHY: Record<LetterType, string> = {
  itemized_request: "Ask for every charge to be listed. Best first step when a bill only shows totals.",
  dispute: "Ask the provider to fix the charges we flagged and hold the account while they review it.",
  appeal: "Ask your insurance to reverse the denial, with a checklist of what to include.",
  financial_assistance: "Ask the hospital to reduce or forgive the bill based on your income.",
};

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = await getUserStore();
  const c = store ? await store.getCase(id) : null;
  if (!c) notFound();
  const a = c.analysis;
  if (!a) {
    return (
      <div className="card space-y-3">
        <h1 className="text-2xl font-bold">We haven&apos;t reviewed this yet</h1>
        <Link className="btn-primary" href="/start">
          Start again
        </Link>
      </div>
    );
  }
  const x = a.extraction;
  const flaggedLines = new Set(a.flags.flatMap((f) => f.lineItemIndexes));

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-brand-700">Your results</p>
        <h1 className="text-2xl font-bold sm:text-3xl">{c.title}</h1>
        {a.mode === "mock" && <p className="mt-1 text-sm text-slate-500">Demo mode: this result comes from a built-in sample, not a live AI review.</p>}
      </div>

      {!x.readable ? (
        <div className="card space-y-3">
          <h2 className="text-xl font-bold">We couldn&apos;t read this clearly</h2>
          <p className="text-slate-700">{x.summary}</p>
          <ul className="list-disc space-y-1 pl-5 text-slate-700">
            {a.nextSteps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
          <Link href="/start" className="btn-primary">
            Try another photo or file
          </Link>
        </div>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="card sm:col-span-2">
              <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">Possible savings</p>
              <p className="mt-1 text-4xl font-bold text-brand-700">{a.possibleSavings > 0 ? `Up to ${usd(a.possibleSavings)}` : "Not sure yet"}</p>
              <p className="mt-2 text-slate-700">
                {a.possibleSavings > 0
                  ? "This is an estimate if the items we flagged are corrected. It isn't guaranteed, but it's worth asking."
                  : "We need more detail to estimate savings. The next steps below will help."}
              </p>
            </div>
            <div className="card space-y-1 text-slate-700">
              <p>
                <span className="text-slate-500">Billed:</span> {usd(x.totals.billed)}
              </p>
              <p>
                <span className="text-slate-500">Insurance paid:</span> {usd(x.totals.insurancePaid)}
              </p>
              <p>
                <span className="text-slate-500">Discounts:</span> {usd(x.totals.adjustments)}
              </p>
              <p className="font-semibold">
                <span className="font-normal text-slate-500">You&apos;re asked to pay:</span> {usd(x.totals.patientOwes)}
              </p>
            </div>
          </section>

          <section className="card space-y-2">
            <h2 className="text-xl font-bold">In plain English</h2>
            <p className="text-slate-700">{x.summary}</p>
            {x.denial && (
              <p className="rounded-xl bg-slate-50 p-3 text-slate-700">
                <span className="font-semibold">Why it was denied: </span>
                {x.denial.plainEnglish}
              </p>
            )}
            {c.deadline && (
              <p className="rounded-xl bg-amber-50 p-3 text-amber-900">
                <span className="font-semibold">Deadline to appeal: around {fmtDate(c.deadline)}.</span> {c.deadlineLabel}
              </p>
            )}
          </section>

          {a.needsHuman && (
            <div className="rounded-xl bg-sky-50 p-4 text-sky-900 ring-1 ring-sky-200">
              <p className="font-semibold">We&apos;re not fully sure about parts of this.</p>
              {x.uncertainty.reasons.length > 0 && (
                <ul className="mt-1 list-disc pl-5">
                  {x.uncertainty.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
              <p className="mt-1">It&apos;s a good idea to call the provider&apos;s billing office or a patient advocate to double-check.</p>
            </div>
          )}

          <section className="space-y-3">
            <h2 className="text-xl font-bold">
              {a.flags.length ? `${a.flags.length} thing${a.flags.length > 1 ? "s" : ""} worth a closer look` : "No obvious problems found"}
            </h2>
            {a.flags.length === 0 && (
              <p className="card text-slate-700">
                We didn&apos;t spot common errors. That doesn&apos;t mean the bill is right. You can still ask for financial assistance or a payment plan.
              </p>
            )}
            {a.flags.map((f) => (
              <article key={f.id} className="card space-y-2" data-flag={f.type}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-3 py-1 text-sm font-semibold ${CONF[f.confidence].cls}`}>{CONF[f.confidence].label}</span>
                  {f.estimatedImpact != null && f.estimatedImpact > 0 && (
                    <span className="rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700">Could save ~{usd(f.estimatedImpact)}</span>
                  )}
                </div>
                <h3 className="text-lg font-semibold">{f.title}</h3>
                <p className="text-slate-700">{f.explanation}</p>
              </article>
            ))}
          </section>

          {x.lineItems.length > 0 && (
            <section className="card space-y-3">
              <h2 className="text-xl font-bold">Your bill, line by line</h2>
              <ul className="divide-y divide-slate-100">
                {x.lineItems.map((li, i) => (
                  <li key={i} className={`py-3 ${flaggedLines.has(i) ? "-mx-2 rounded-lg bg-amber-50 px-2" : ""}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">{li.plainEnglish}</p>
                        <p className="text-sm text-slate-500">
                          {li.description}
                          {li.code ? ` · code ${li.code}` : ""}
                          {li.date ? ` · ${li.date}` : ""}
                          {flaggedLines.has(i) ? " · flagged" : ""}
                        </p>
                      </div>
                      <p className="shrink-0 font-semibold">{usd(li.amount)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card space-y-3">
            <h2 className="text-xl font-bold">What to do next</h2>
            <ol className="list-decimal space-y-2 pl-5 text-slate-700">
              {a.nextSteps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </section>

          {a.recommendedLetters.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xl font-bold">Get a ready-to-send letter</h2>
              <p className="text-slate-700">Preview and edit for free. {formatPrice()} to download the final PDF.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {a.recommendedLetters.map((t, i) => (
                  <div key={t} className="card flex flex-col justify-between gap-3">
                    <div>
                      {i === 0 && <p className="text-sm font-semibold text-brand-700">Recommended first</p>}
                      <h3 className="text-lg font-semibold">{LETTER_LABELS[t]}</h3>
                      <p className="text-slate-700">{LETTER_WHY[t]}</p>
                    </div>
                    <LetterButton caseId={c.id} type={t} primary={i === 0} />
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <SaveCaseToggle caseId={c.id} saved={c.saved} expiresAt={c.expiresAt} />
      <Disclaimer />
    </div>
  );
}
