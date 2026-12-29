"use client";
import { useMemo, useState } from "react";
// @ts-ignore - plain JS core, tested with node:test
import { scoreLead, phoneActions } from "../lib/scoring.mjs";
import BriefingButton from "./BriefingButton";

// Interactive scorer: a rep can score a real enquiry live, not just view demo leads.
export default function ScoreForm() {
  const [f, setF] = useState({ budgetLakh: 80, propertyPriceLakh: 92, timeline: "1-3m",
    funding: "none", siteVisits: 1, brochureDownloads: 1, replies: 1,
    phone: "", email: "", preferredChannel: "WhatsApp", localityMatch: true, source: "portal" });
  const set = (k: string, v: any) => setF((p) => ({ ...p, [k]: v }));
  const r = useMemo(() => scoreLead(f), [f]);
  const num = (k: string) => (e: any) => set(k, Number(e.target.value));
  const cls = "w-full rounded bg-slate-900 border border-slate-600 px-2 py-1.5 text-sm";
  return (
    <section aria-labelledby="score-form-h" className="mt-10 rounded-xl border border-slate-700 bg-slate-800/60 p-5">
      <h2 id="score-form-h" className="text-lg font-semibold">Score a new enquiry</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className="text-sm">Budget (₹ lakh)<input type="number" min="0" className={cls} value={f.budgetLakh} onChange={num("budgetLakh")} /></label>
        <label className="text-sm">Property price (₹ lakh)<input type="number" min="0" className={cls} value={f.propertyPriceLakh} onChange={num("propertyPriceLakh")} /></label>
        <label className="text-sm">Timeline<select className={cls} value={f.timeline} onChange={(e) => set("timeline", e.target.value)}>
          <option value="immediate">Immediate</option><option value="1-3m">1–3 months</option>
          <option value="3-6m">3–6 months</option><option value="exploring">Just exploring</option></select></label>
        <label className="text-sm">Site visits<input type="number" min="0" className={cls} value={f.siteVisits} onChange={num("siteVisits")} /></label>
        <label className="text-sm">Brochure downloads<input type="number" min="0" className={cls} value={f.brochureDownloads} onChange={num("brochureDownloads")} /></label>
        <label className="text-sm">Replies<input type="number" min="0" className={cls} value={f.replies} onChange={num("replies")} /></label>
        <label className="text-sm">Phone<input type="tel" className={cls} value={f.phone} placeholder="+91…" onChange={(e) => set("phone", e.target.value)} /></label>
        <label className="text-sm">Email<input type="email" className={cls} value={f.email} placeholder="name@example.com" onChange={(e) => set("email", e.target.value)} /></label>
        <label className="text-sm">Preferred channel<select className={cls} value={f.preferredChannel} onChange={(e) => set("preferredChannel", e.target.value)}>
          <option>WhatsApp</option><option>Call</option><option>Email</option><option>SMS</option></select></label>
        <label className="text-sm">Source<select className={cls} value={f.source} onChange={(e) => set("source", e.target.value)}>
          <option value="referral">Referral</option><option value="walkin">Walk-in</option><option value="website">Website</option>
          <option value="portal">Portal</option><option value="ad">Ad</option></select></label>
        <label className="text-sm">Funding<select className={cls} value={f.funding} onChange={(e) => set("funding", e.target.value)}>
          <option value="none">Not yet arranged</option><option value="pre-approved">Home-loan pre-approved</option>
          <option value="cash">Cash buyer (no loan)</option></select></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.localityMatch} onChange={(e) => set("localityMatch", e.target.checked)} /> Locality matches inventory</label>
      </div>
      <div className="mt-4 rounded-lg border border-slate-600 bg-slate-900/60 p-4" aria-live="polite">
        <p className="text-lg"><strong>Result: {r.score}/100 \u00b7 {r.tier}</strong></p>
        <p className="mt-1 text-sm text-emerald-300">Next action: {r.nextAction}</p>
        {r.gateNote && <p className="mt-1 text-sm text-amber-200">{r.gateNote}</p>}
        <p className="mt-1 text-xs text-slate-400">Note: email-only leads can never be Hot by design — Hot requires a reachable phone for contact within the hour; email is a Warm follow-up channel.</p>
        <ul className="mt-3 flex flex-wrap gap-2 text-xs text-slate-200" aria-label="Why this score">
          {r.positives.map((x: string) => <li key={x} className="rounded bg-slate-700/70 px-2 py-1">{x}</li>)}
        </ul>
        {r.missing.length > 0 && <p className="mt-2 text-xs text-amber-200">Missing: {r.missing.join(" \u00b7 ")}</p>}
        {(() => { const a = phoneActions(f.phone); return a ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={a.call} className="inline-flex min-h-[44px] items-center rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950">Call this lead</a>
            <a href={a.whatsapp} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center rounded-lg border border-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-200">WhatsApp this lead</a>
          </div>) : <p className="mt-3 text-sm text-slate-400">Enter a plausible unmasked phone to enable Call / WhatsApp actions.</p>; })()}
        <BriefingButton lead={{ name: "This enquiry", ...f }} resetKey={JSON.stringify(f)} />
      </div>
    </section>
  );
}
