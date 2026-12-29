"use client";
import { useEffect, useState } from "react";
// @ts-ignore - plain JS module, tested with node:test
import { briefingLabel } from "../lib/briefing-label.mjs";

// Request-time briefing: nothing is generated until the rep clicks, and the
// server recomputes the score. `resetKey` clears a stale briefing when the
// underlying lead/form values change.
export default function BriefingButton({ lead, resetKey }: { lead: any; resetKey?: string }) {
  const [state, setState] = useState<{ status: string; result?: any }>({ status: "idle" });
  useEffect(() => { setState({ status: "idle" }); }, [resetKey]);

  async function generate() {
    setState({ status: "loading" });
    try {
      const res = await fetch("/api/briefing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lead }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setState({ status: "done", result: await res.json() });
    } catch {
      setState({ status: "error" });
    }
  }

  return (
    <div className="mt-3">
      <button type="button" onClick={generate} disabled={state.status === "loading"}
        className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-500 px-4 py-2 text-sm font-medium text-slate-100 disabled:opacity-60">
        {state.status === "loading" ? "Generating briefing…"
          : state.status === "done" ? "Regenerate AI briefing" : "Generate AI briefing"}
      </button>
      <div aria-live="polite">
        {state.status === "done" && (
          <p className="mt-2 text-sm text-slate-200">{state.result.text}
            <span className="text-slate-400"> ({briefingLabel(state.result)})</span></p>
        )}
        {state.status === "error" && (
          <p className="mt-2 text-sm text-amber-200">Briefing request failed — please try again.</p>
        )}
      </div>
    </div>
  );
}
