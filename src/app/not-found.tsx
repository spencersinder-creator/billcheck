import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card mx-auto max-w-md space-y-3 text-center">
      <h1 className="text-2xl font-bold">We couldn&apos;t find that</h1>
      <p className="text-slate-700">It may have been deleted, or it belongs to a different browser or device.</p>
      <Link href="/tracker" className="btn-primary">
        Go to my cases
      </Link>
    </div>
  );
}
