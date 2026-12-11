export function Disclaimer({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <p className="text-sm text-slate-600">
        BillCheck is a helper, not a lawyer or doctor. This isn&apos;t legal or medical advice, and we can&apos;t promise a result. When in doubt, call the
        provider&apos;s billing office or a patient advocate.
      </p>
    );
  }
  return (
    <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
      <p className="font-semibold">A friendly note</p>
      <p className="mt-1">
        BillCheck helps you spot possible problems and write letters, but it isn&apos;t legal or medical advice, and we can&apos;t promise any outcome.
        Our review can be wrong. If something doesn&apos;t look right, call the provider&apos;s billing office, your insurer, or a patient advocate.
      </p>
    </div>
  );
}
