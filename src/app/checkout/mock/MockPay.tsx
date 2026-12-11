"use client";

import { useState } from "react";

export function MockPay({ letterId, sessionId }: { letterId: string; sessionId: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="btn-primary w-full"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const res = await fetch("/api/checkout/mock-complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ letterId, sessionId }),
        });
        const data = await res.json();
        window.location.href = data.url ?? `/letters/${letterId}`;
      }}
    >
      {busy ? "Processing…" : "Pay (demo)"}
    </button>
  );
}
