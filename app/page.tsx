// @ts-ignore - plain JS core, tested with node:test
import { scoreLead, rankLeads } from "../lib/scoring.mjs";
// @ts-ignore
import { SAMPLE_LEADS } from "../lib/leads.mjs";
import LeadBoard from "./LeadBoard";
import ScoreForm from "./ScoreForm";

// Static page: scores only. AI briefings are generated at request time via
// /api/briefing when a rep clicks "Generate AI briefing" — never frozen here.
export default function Page() {
  const ranked = rankLeads(SAMPLE_LEADS.map((lead: any) => ({ lead, ...scoreLead(lead) })));
  const hot = ranked.filter((r: any) => r.tier === "Hot").length;

  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-3xl font-bold">SKG Lead Scoring</h1>
      <p className="mt-2 text-slate-300">
        Rule-based lead scoring with an on-demand AI-written rep briefing for real-estate
        enquiries. The score is transparent rules (auditable, no training data needed yet);
        click “Generate AI briefing” on any lead and the briefing is written at that moment,
        server-side. Demo data: 6 fictional Jaipur leads with clearly fictional sequential
        phones (+91-90000-0000x, labelled on each card; Call/WhatsApp disabled for demo
        leads so nobody dials them). {hot} hot lead(s) right now — call these first.
      </p>
      <LeadBoard ranked={ranked} />
      <ScoreForm />
      <footer className="mt-10 text-sm text-slate-400">
        Scoring: budget fit 25 · timeline 20 · funding readiness (cash or loan
        pre-approved) 15 · engagement 15 · contactability 10 (channel points only with a
        matching phone/email on file) · locality match 10 · source quality 5. Hot also
        requires budget fit ≥18, timeline ≥15 and a reachable phone, so an unaffordable,
        just-exploring or unreachable lead can never be Hot. Intentional: an email-only
        lead can never be Hot — Hot means phone/WhatsApp contact within the hour; email
        is a Warm follow-up channel. Leads are ranked tier-first, then by score.
      </footer>
    </main>
  );
}
