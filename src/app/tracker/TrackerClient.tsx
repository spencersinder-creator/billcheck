"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { STATUS_LABELS, type CaseStatus } from "@/lib/types";

export function CaseControls(p: { id: string; status: CaseStatus; saved: boolean; reminderAt: string | null; reminderEmail: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(p.reminderAt?.slice(0, 10) ?? "");
  const [email, setEmail] = useState(p.reminderEmail ?? "");
  const [msg, setMsg] = useState("");

  async function patch(body: object) {
    const res = await fetch(`/api/cases/${p.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) setMsg((await res.json()).error ?? "Couldn't save.");
    else {
      setMsg("");
      router.refresh();
    }
    return res.ok;
  }

  async function del() {
    if (!window.confirm("Delete this case, its upload and letters? This can't be undone.")) return;
    await fetch(`/api/cases/${p.id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="space-y-3 border-t border-slate-100 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`status-${p.id}`}>
          Status
        </label>
        <select id={`status-${p.id}`} className="input w-auto py-2" value={p.status} onChange={(e) => patch({ status: e.target.value })}>
          {(Object.keys(STATUS_LABELS) as CaseStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <button className="btn-secondary py-2" onClick={() => setOpen(!open)}>
          {p.reminderAt ? "Change reminder" : "Set a reminder"}
        </button>
        <button className="btn-secondary py-2" onClick={() => patch({ saved: !p.saved })}>
          {p.saved ? "Kept ✓" : "Keep this case"}
        </button>
        <button className="btn-danger py-2" onClick={del}>
          Delete
        </button>
      </div>
      {open && (
        <form
          className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await patch(
              date && email ? { reminderAt: new Date(date + "T15:00:00Z").toISOString(), reminderEmail: email } : { reminderAt: null, reminderEmail: null },
            );
            if (ok) setOpen(false);
          }}
        >
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Reminder date" />
          <input type="email" className="input" value={email} placeholder="you@example.com" onChange={(e) => setEmail(e.target.value)} aria-label="Email for reminder" />
          <button className="btn-primary">{date && email ? "Save reminder" : "Turn off"}</button>
        </form>
      )}
      {msg && <p className="text-sm text-red-700">{msg}</p>}
    </div>
  );
}
