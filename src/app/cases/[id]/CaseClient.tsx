"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { LetterType } from "@/lib/types";

export function LetterButton({ caseId, type, primary }: { caseId: string; type: LetterType; primary?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function go() {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/cases/${caseId}/letters`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type }) });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Something went wrong.");
      setBusy(false);
      return;
    }
    router.push(`/letters/${data.id}`);
  }
  return (
    <div>
      <button className={primary ? "btn-primary w-full" : "btn-secondary w-full"} onClick={go} disabled={busy}>
        {busy ? "Preparing…" : "Preview this letter"}
      </button>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}

export function SaveCaseToggle({ caseId, saved, expiresAt }: { caseId: string; saved: boolean; expiresAt: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function toggle() {
    setBusy(true);
    await fetch(`/api/cases/${caseId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ saved: !saved }) });
    setBusy(false);
    router.refresh();
  }
  return (
    <div className="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-slate-700">
        {saved
          ? "This case is saved. It won't be auto-deleted, and you can delete it any time."
          : `Your upload will be deleted automatically on ${expiresAt ? new Date(expiresAt).toLocaleDateString("en-US", { month: "long", day: "numeric" }) : "day 30"} unless you save this case.`}
      </p>
      <button className={saved ? "btn-secondary" : "btn-primary"} onClick={toggle} disabled={busy}>
        {saved ? "Stop keeping it" : "Keep this case"}
      </button>
    </div>
  );
}
