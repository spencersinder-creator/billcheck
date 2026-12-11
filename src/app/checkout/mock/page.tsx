import { notFound } from "next/navigation";
import { isMock } from "@/lib/env";
import { formatPrice } from "@/config/pricing";
import { MockPay } from "./MockPay";

export default async function MockCheckout({ searchParams }: { searchParams: Promise<{ letter?: string; session_id?: string }> }) {
  if (!isMock()) notFound();
  const { letter, session_id } = await searchParams;
  if (!letter || !session_id) notFound();
  return (
    <div className="card mx-auto max-w-md space-y-4 text-center">
      <p className="rounded-lg bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900">Demo checkout: no real payment is taken</p>
      <h1 className="text-2xl font-bold">BillCheck letter</h1>
      <p className="text-3xl font-bold">{formatPrice()}</p>
      <MockPay letterId={letter} sessionId={session_id} />
    </div>
  );
}
