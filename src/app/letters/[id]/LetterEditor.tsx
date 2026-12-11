"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { CaseStatus, LetterType } from "@/lib/types";

interface Props {
  letterId: string;
  caseId: string;
  type: LetterType;
  initialBody: string;
  paid: boolean;
  price: string;
  checklist: string[];
  sendTo: { name: string; address: string | null; how: string };
  caseStatus: CaseStatus;
}

export function LetterEditor(p: Props) {
  const router = useRouter();
  const [body, setBody] = useState(p.initialBody);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "dirty">("saved");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(p.caseStatus === "sent" || p.caseStatus === "waiting" || p.caseStatus === "resolved");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function save(text = body) {
    setSaveState("saving");
    const res = await fetch(`/api/letters/${p.letterId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: text }) });
    setSaveState(res.ok ? "saved" : "dirty");
  }

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  function onChange(v: string) {
    setBody(v);
    setSaveState("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => save(v), 1200);
  }

  async function pay() {
    setBusy(true);
    setError("");
    if (saveState !== "saved") await save();
    const res = await fetch(`/api/letters/${p.letterId}/checkout`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Couldn't start checkout. Please try again.");
      setBusy(false);
      return;
    }
    window.location.href = data.url;
  }

  async function markSent() {
    setBusy(true);
    const res = await fetch(`/api/cases/${p.caseId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markSent: { letterType: p.type, email: email.trim() || null } }),
    });
    setBusy(false);
    if (res.ok) {
      setSent(true);
      router.refresh();
    } else setError("Please check the email address.");
  }

  const unfilled = (body.match(/\[[^\]]+\]/g) ?? []).length;

  return (
    <div className="space-y-6">
      <section className="card space-y-3">
        <div className="flex items-center justify-between">
          <label htmlFor="letter" className="text-lg font-semibold">
            Your letter
          </label>
          <span className="text-sm text-slate-500" aria-live="polite">
            {saveState === "saving" ? "Saving…" : saveState === "dirty" ? "Unsaved changes" : "Saved"}
          </span>
        </div>
        <textarea
          id="letter"
          className="input min-h-[60vh] font-serif text-[15px] leading-relaxed"
          value={body}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => saveState === "dirty" && save()}
          spellCheck
        />
        {unfilled > 0 && (
          <p className="text-sm text-amber-800">
            {unfilled} spot{unfilled > 1 ? "s" : ""} still in [brackets] to fill in before you send it.
          </p>
        )}
      </section>

      <section className="card space-y-3">
        {p.paid ? (
          <>
            <p className="font-semibold text-brand-700">✓ Paid. Your letter is ready to download.</p>
            <a className="btn-primary w-full sm:w-auto" href={`/api/letters/${p.letterId}/pdf`} data-testid="download-pdf">
              Download PDF
            </a>
            <p className="text-sm text-slate-600">You can keep editing and download again any time.</p>
          </>
        ) : (
          <>
            <p className="text-slate-700">Happy with it? Download a clean, ready-to-print PDF for {p.price}. One-time payment, no subscription.</p>
            <button className="btn-primary w-full sm:w-auto" onClick={pay} disabled={busy}>
              {busy ? "Opening secure checkout…" : `Pay ${p.price} and download`}
            </button>
          </>
        )}
        {error && <p className="text-red-700">{error}</p>}
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="card space-y-2">
          <h2 className="text-lg font-semibold">What to include</h2>
          <ul className="space-y-2">
            {p.checklist.map((item) => (
              <li key={item} className="flex gap-3">
                <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-brand-600" aria-label={item} />
                <span className="text-slate-700">{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="card space-y-2">
          <h2 className="text-lg font-semibold">Where to send it</h2>
          <p className="font-medium">{p.sendTo.name}</p>
          {p.sendTo.address ? <p className="whitespace-pre-line text-slate-700">{p.sendTo.address}</p> : <p className="text-slate-500">Use the address on your bill or letter.</p>}
          <p className="text-slate-700">{p.sendTo.how}</p>
          <p className="text-sm text-slate-600">Keep a copy of everything you send.</p>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">After you send it</h2>
        {sent ? (
          <p className="text-brand-700">✓ Marked as sent. You&apos;ll find it in your tracker{email ? " and we'll email you a reminder to follow up in 30 days" : ""}.</p>
        ) : (
          <>
            <p className="text-slate-700">Mark it as sent and we&apos;ll track it. Want a reminder to follow up in 30 days? Add your email (optional).</p>
            <input type="email" className="input" placeholder="you@example.com (optional)" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            <p className="text-xs text-slate-500">Reminder emails never include details about your bill.</p>
            <button className="btn-secondary" onClick={markSent} disabled={busy}>
              I sent it
            </button>
          </>
        )}
      </section>
    </div>
  );
}
