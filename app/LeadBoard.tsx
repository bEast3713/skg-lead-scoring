"use client";
import { useState } from "react";
// @ts-ignore - plain JS core, tested with node:test
import { phoneActions } from "../lib/scoring.mjs";
import BriefingButton from "./BriefingButton";

const tierStyle: Record<string, string> = {
  Hot: "bg-red-500/20 text-red-200 border-red-400/50",
  Warm: "bg-amber-500/20 text-amber-200 border-amber-400/50",
  Cold: "bg-sky-500/20 text-sky-200 border-sky-400/50",
};
const timelineLabel: Record<string, string> = {
  immediate: "Buying immediately", "1-3m": "Buying in 1\u20133 months",
  "3-6m": "Buying in 3\u20136 months", exploring: "Just exploring",
};
const FILTERS = ["All", "Hot", "Warm", "Cold"] as const;

// Sales workflow: filter to Hot, then Call / WhatsApp in one tap.
// Demo leads carry clearly fictional sequential phones (+91-90000-0000x) so
// scoring counts them reachable, but demo:true disables the actions —
// nobody should dial a fictional number. Live tel:/wa.me links appear only
// for a non-demo lead with a plausible number.
export default function LeadBoard({ ranked }: { ranked: any[] }) {
  const [filter, setFilter] = useState<string>("All");
  const shown = ranked.filter((r) => filter === "All" || r.tier === filter);
  const count = (t: string) => ranked.filter((r) => t === "All" || r.tier === t).length;
  return (
    <section aria-label="Ranked leads">
      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filter by tier">
        {FILTERS.map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
            className={`min-h-[44px] rounded-full border px-4 py-2 text-sm font-medium ${filter === f ? "bg-emerald-500 text-slate-950 border-emerald-400" : "border-slate-600 text-slate-200"}`}>
            {f === "All" ? "All leads" : `${f} only`} ({count(f)})
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-slate-400" aria-live="polite">
        Showing {shown.length} of {ranked.length} leads{filter !== "All" ? ` \u2014 ${filter} only, call these first` : ""}.
      </p>
      <div className="mt-4 grid gap-4">
        {shown.map(({ lead, score, tier, positives, missing, gateNote, nextAction }: any) => {
          const actions = lead.demo ? null : phoneActions(lead.phone);
          return (
            <article key={lead.id} className="rounded-xl border border-slate-700 bg-slate-800/60 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">{lead.name}</h2>
                  <p className="text-sm text-slate-300">{lead.demo && lead.phone ? `${lead.phone} (fictional demo number) · ` : ""}{lead.property} \u00b7 Budget \u20b9{lead.budgetLakh}L vs \u20b9{lead.propertyPriceLakh}L \u00b7 {timelineLabel[lead.timeline] ?? lead.timeline}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`rounded-full border px-3 py-1 text-sm font-medium ${tierStyle[tier]}`}>{tier}</span>
                  <span className="text-2xl font-bold" aria-label={`Score ${score} out of 100`}>{score}</span>
                </div>
              </div>
              <div className="mt-3 h-2 rounded bg-slate-700" role="progressbar" aria-label={`${lead.name} score`} aria-valuenow={score} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-2 rounded bg-emerald-400" style={{ width: `${score}%` }} />
              </div>
              <ul className="mt-3 flex flex-wrap gap-2 text-xs text-slate-200" aria-label="Why this score">
                {positives.map((r: string) => <li key={r} className="rounded bg-slate-700/70 px-2 py-1">{r}</li>)}
              </ul>
              {missing.length > 0 && (
                <p className="mt-2 text-xs text-amber-200">Missing: {missing.join(" \u00b7 ")}</p>
              )}
              {gateNote && <p className="mt-2 text-sm text-amber-200">{gateNote}</p>}
              <BriefingButton lead={lead} />
              <p className="mt-2 text-sm text-emerald-300">Next action: {nextAction}{lead.demo && tier === "Hot" ? " (in a live system — this demo lead's phone is fictional, so Call/WhatsApp below are disabled; do not dial it)" : ""}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {actions ? (<>
                  <a href={actions.call} className="inline-flex min-h-[44px] items-center rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950">Call {lead.name.split(" ")[0]}</a>
                  <a href={actions.whatsapp} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center rounded-lg border border-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-200">WhatsApp</a>
                </>) : (
                  <span className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-400" aria-disabled="true">
                    {lead.demo ? `Call / WhatsApp disabled \u2014 fictional demo lead${lead.phone ? ` (${lead.phone})` : " (no phone)"}` : `Call / WhatsApp unavailable \u2014 no reachable phone (${lead.phone || "none"})`}
                  </span>
                )}
              </div>
            </article>
          );
        })}
        {shown.length === 0 && <p className="text-slate-300">No {filter} leads right now.</p>}
      </div>
    </section>
  );
}
