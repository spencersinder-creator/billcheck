"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { US_STATES, INSURANCE_LABELS, GOAL_LABELS, type InsuranceType, type Goal } from "@/lib/types";

const SAMPLES = [
  { id: "er-visit", label: "ER visit bill (itemized)", hint: "Has a few errors to find" },
  { id: "surprise-anesthesia", label: "Surprise anesthesia bill", hint: "Out-of-network doctor, not itemized" },
  { id: "mri-denial", label: "MRI denial letter", hint: "Insurance said no" },
];

const MAX_EDGE = 2200;

/** Shrinks large phone photos (and converts iPhone HEIC where the browser can) to a JPEG before upload. */
async function prepareFile(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.type !== "image/heic" && file.type !== "image/heif" && file.size < 4_000_000) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.88));
    return blob ? new File([blob], "bill.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

type Phase = "pick" | "questions" | "working";

export function StartFlow({ showSamples }: { showSamples: boolean }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("pick");
  const [file, setFile] = useState<File | null>(null);
  const [fileLabel, setFileLabel] = useState("");
  const [state, setState] = useState("");
  const [insurance, setInsurance] = useState<InsuranceType | "">("");
  const [goal, setGoal] = useState<Goal | "">("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onPick(f: File | undefined) {
    if (!f) return;
    setError("");
    setFileLabel(f.name || "Photo");
    setFile(await prepareFile(f));
    setPhase("questions");
  }

  async function useSample(id: string, label: string) {
    setError("");
    const res = await fetch(`/samples/${id}.pdf`);
    const blob = await res.blob();
    setFile(new File([blob], `${id}.pdf`, { type: "application/pdf" }));
    setFileLabel(`Sample: ${label}`);
    if (id === "mri-denial") setGoal("appeal");
    if (id === "surprise-anesthesia") setGoal("errors");
    setPhase("questions");
  }

  async function submit() {
    if (!file || !state || !insurance || !goal) {
      setError("Please answer all three questions.");
      return;
    }
    setError("");
    setPhase("working");
    setStatus("Uploading securely…");
    const form = new FormData();
    form.append("file", file);
    form.append("state", state);
    form.append("insuranceType", insurance);
    form.append("goal", goal);
    const res = await fetch("/api/cases", { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Upload failed. Please try again.");
      setPhase("questions");
      return;
    }
    setStatus("Reading your document. This usually takes under a minute…");
    const a = await fetch(`/api/cases/${data.id}/analyze`, { method: "POST" });
    if (!a.ok) {
      const d = await a.json().catch(() => ({}));
      setError(d.error || "We couldn't finish the review. Please try again.");
      setPhase("questions");
      return;
    }
    router.push(`/cases/${data.id}`);
  }

  if (phase === "working") {
    return (
      <div className="card mx-auto max-w-lg space-y-4 text-center" role="status" aria-live="polite">
        <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
        <p className="text-lg font-semibold">{status}</p>
        <p className="text-slate-600">Take a breath. We&apos;re going through it line by line so you don&apos;t have to.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <p className="text-sm font-semibold text-brand-700">Step {phase === "pick" ? 1 : 2} of 2</p>
        <h1 className="text-2xl font-bold sm:text-3xl">{phase === "pick" ? "Add your bill or letter" : "A few quick questions"}</h1>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800 ring-1 ring-red-200">
          {error}
        </p>
      )}

      {phase === "pick" && (
        <div className="space-y-4">
          <div className="card space-y-3">
            <p className="text-slate-700">A medical bill, itemized bill, insurance Explanation of Benefits (EOB), or a denial letter. Lay it flat in good light.</p>
            <button className="btn-primary w-full text-lg" onClick={() => cameraRef.current?.click()}>
              📷 Take a photo
            </button>
            <button className="btn-secondary w-full" onClick={() => fileRef.current?.click()}>
              Choose a PDF or photo
            </button>
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onPick(e.target.files?.[0])} />
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
              className="hidden"
              data-testid="file-input"
              onChange={(e) => onPick(e.target.files?.[0])}
            />
            <p className="text-sm text-slate-500">PDF, JPG, PNG or HEIC, up to 10 MB. Encrypted and auto-deleted after 30 days unless you save it.</p>
          </div>
          <details className="card" open={showSamples}>
            <summary className="cursor-pointer text-base font-semibold">Just looking? Try a sample bill</summary>
            <div className="mt-3 grid gap-2">
              {SAMPLES.map((s) => (
                <button key={s.id} className="btn-secondary justify-between text-left" onClick={() => useSample(s.id, s.label)}>
                  <span>{s.label}</span>
                  <span className="text-sm font-normal text-slate-500">{s.hint}</span>
                </button>
              ))}
            </div>
          </details>
        </div>
      )}

      {phase === "questions" && (
        <div className="space-y-5">
          <p className="rounded-xl bg-brand-50 px-4 py-3 text-brand-700">
            ✓ Got it: {fileLabel}{" "}
            <button className="ml-2 underline" onClick={() => setPhase("pick")}>
              change
            </button>
          </p>
          <div className="card space-y-2">
            <label htmlFor="state" className="label">
              1. Which state do you live in?
            </label>
            <select id="state" className="input" value={state} onChange={(e) => setState(e.target.value)}>
              <option value="">Choose your state</option>
              {US_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <fieldset className="card space-y-2">
            <legend className="label">2. What kind of insurance do you have?</legend>
            {(Object.keys(INSURANCE_LABELS) as InsuranceType[]).map((k) => (
              <label key={k} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-4 py-3 ring-1 ${insurance === k ? "bg-brand-50 ring-brand-500" : "ring-slate-200"}`}>
                <input type="radio" name="insurance" value={k} checked={insurance === k} onChange={() => setInsurance(k)} className="h-5 w-5 accent-brand-600" />
                {INSURANCE_LABELS[k]}
              </label>
            ))}
          </fieldset>
          <fieldset className="card space-y-2">
            <legend className="label">3. What would you like to do?</legend>
            {(Object.keys(GOAL_LABELS) as Goal[]).map((k) => (
              <label key={k} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-4 py-3 ring-1 ${goal === k ? "bg-brand-50 ring-brand-500" : "ring-slate-200"}`}>
                <input type="radio" name="goal" value={k} checked={goal === k} onChange={() => setGoal(k)} className="h-5 w-5 accent-brand-600" />
                {GOAL_LABELS[k]}
              </label>
            ))}
          </fieldset>
          <button className="btn-primary w-full text-lg" onClick={submit}>
            Review my bill (free)
          </button>
        </div>
      )}
    </div>
  );
}
