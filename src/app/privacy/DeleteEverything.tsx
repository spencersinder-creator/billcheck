"use client";

import { useState } from "react";

export function DeleteEverything() {
  const [state, setState] = useState<"idle" | "confirm" | "busy" | "done">("idle");
  if (state === "done") return <p className="font-semibold text-brand-700">✓ Everything has been deleted.</p>;
  if (state === "confirm" || state === "busy")
    return (
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          className="btn-danger bg-red-600 text-white hover:bg-red-700"
          disabled={state === "busy"}
          onClick={async () => {
            setState("busy");
            await fetch("/api/me", { method: "DELETE" });
            setState("done");
          }}
        >
          Yes, delete everything
        </button>
        <button className="btn-secondary" onClick={() => setState("idle")}>
          Cancel
        </button>
      </div>
    );
  return (
    <button className="btn-danger" onClick={() => setState("confirm")}>
      Delete everything
    </button>
  );
}
