import { notFound } from "next/navigation";
import Link from "next/link";
import { getSystemStore, getUserStore } from "@/lib/session";
import { verifySession } from "@/lib/payments";
import { LETTER_LABELS } from "@/lib/types";
import { formatPrice } from "@/config/pricing";
import { Disclaimer } from "@/components/Disclaimer";
import { LetterEditor } from "./LetterEditor";
import { log } from "@/lib/log";

export const metadata = { title: "Your letter | BillCheck", robots: { index: false, follow: false } };

export default async function LetterPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ session_id?: string; canceled?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const store = await getUserStore();
  let letter = store ? await store.getLetter(id) : null;
  if (!store || !letter) notFound();

  // Unlock right away on return from Stripe, even if the webhook hasn't arrived yet.
  if (!letter.paid && sp.session_id && sp.session_id === letter.stripeSessionId) {
    try {
      if (await verifySession(sp.session_id, letter.id, getSystemStore())) letter = (await store.getLetter(id))!;
    } catch (err) {
      log.error("payment.verify_failed", err, { letterId: id });
    }
  }
  const c = await store.getCase(letter.caseId);

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/cases/${letter.caseId}`} className="text-sm font-semibold text-brand-700">
          ← Back to results
        </Link>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{LETTER_LABELS[letter.type]}</h1>
        <p className="text-slate-700">
          Fill in the parts in [brackets], and change anything you like. It&apos;s your letter.
        </p>
      </div>
      {sp.canceled && <p className="rounded-xl bg-slate-100 p-4">Payment was canceled. Your letter is still here whenever you&apos;re ready.</p>}
      <LetterEditor
        letterId={letter.id}
        caseId={letter.caseId}
        type={letter.type}
        initialBody={letter.draft.body}
        paid={letter.paid}
        price={formatPrice()}
        checklist={letter.draft.checklist}
        sendTo={letter.draft.sendTo}
        caseStatus={c?.status ?? "letter_ready"}
      />
      <Disclaimer />
    </div>
  );
}
