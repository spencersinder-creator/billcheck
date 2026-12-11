import Link from "next/link";
import { formatPrice } from "@/config/pricing";

const steps = [
  { n: 1, title: "Snap or upload your bill", body: "A photo from your phone works. So does a PDF, an itemized bill, an insurance EOB, or a denial letter." },
  { n: 2, title: "Answer 3 quick questions", body: "Your state, your type of insurance, and what you'd like to happen." },
  { n: 3, title: "Get answers and a letter", body: "See your bill explained line by line, possible errors, and a ready-to-send letter." },
];

export default function Home() {
  return (
    <div className="space-y-12">
      <section className="space-y-5 pt-2 text-center sm:pt-8">
        <h1 className="text-3xl font-bold leading-tight sm:text-5xl">Find errors in your medical bill and get an appeal letter in minutes</h1>
        <p className="mx-auto max-w-2xl text-lg text-slate-700">
          Medical bills are confusing, and mistakes are common. BillCheck explains your bill in plain English, points out charges worth questioning, and
          helps you push back calmly.
        </p>
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <Link href="/start" className="btn-primary w-full text-lg sm:w-auto">
            Upload my bill
          </Link>
          <Link href="/start?sample=1" className="btn-secondary w-full sm:w-auto">
            Try a sample bill
          </Link>
        </div>
        <p className="text-sm text-slate-600">Free to check your bill. Letters are {formatPrice()} each, only if you want one.</p>
      </section>

      <section aria-labelledby="how" className="space-y-4">
        <h2 id="how" className="text-2xl font-bold">
          How it works
        </h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {steps.map((s) => (
            <li key={s.n} className="card">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 text-lg font-bold text-brand-700">{s.n}</div>
              <h3 className="text-lg font-semibold">{s.title}</h3>
              <p className="mt-1 text-slate-700">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="card space-y-3">
        <h2 className="text-xl font-bold">What we look for</h2>
        <ul className="grid gap-2 text-slate-700 sm:grid-cols-2">
          <li>• The same charge billed twice</li>
          <li>• Visits billed at a higher level than the care you got</li>
          <li>• Tests split up to charge more (&quot;unbundling&quot;)</li>
          <li>• Charges for things you didn&apos;t receive</li>
          <li>• Surprise out-of-network bills</li>
          <li>• Insurance discounts that weren&apos;t applied</li>
          <li>• Denials that are often overturned on appeal</li>
          <li>• Bills that aren&apos;t itemized yet</li>
        </ul>
      </section>

      <section className="card space-y-2">
        <h2 className="text-xl font-bold">Your information stays private</h2>
        <p className="text-slate-700">
          Files are encrypted. Uploads are deleted automatically after 30 days unless you choose to save your case, and you can delete everything with one
          click at any time. We never sell your data.
        </p>
      </section>
    </div>
  );
}
