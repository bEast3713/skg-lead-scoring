# SKG Lead Scoring — Rule-Based Scoring with an AI-Written Briefing

**Live demo:** https://skg-lead-scoring-beast3713s-projects.vercel.app

Built by Shubh Bansal for the SKG Real Estate Developers LLP AI Product Development Internship assignment (chosen use case: **AI Lead Scoring / Lead Qualification System**).

## The problem
Working assumption (not measured at SKG — to validate with the sales team): a real-estate team gets enquiries from portals, ads, walk-ins and referrals, more than it can call well, and reps may spend hours on cold leads (budget far below price, "just exploring", unreachable) while ready buyers (budget ready, loan pre-approved, visited the site twice) wait. Whether that is SKG's actual bottleneck is an assumption of this prototype, not a measured fact. What is true either way: there is no consistent, explainable way to decide **who to call first**.

## The solution
Every lead is scored 0–100 from transparent signals, tiered Hot / Warm / Cold, with the exact reasons shown and a concrete, channel-aware next action:

| Signal | Points |
|---|---|
| Budget fit vs property price | 25 |
| Buying timeline | 20 |
| Funding readiness (cash buyer or home-loan pre-approved) | 15 |
| Engagement (site visits, brochure downloads, replies) | 15 |
| Contactability (reachable phone 6 + preferred channel 4, channel points only when the matching phone/email is on file) | 10 |
| Locality match with inventory | 10 |
| Source quality (referral/walk-in > portal > cold ad) | 5 |

Dashboard ranks 6 fictional Jaipur demo leads (clearly fictional sequential phones +91-90000-0000x, labelled fictional on each card — Call/WhatsApp actions disabled for demo leads so nobody dials them, live only for a non-demo plausible number), with All/Hot/Warm/Cold filters, positive reason chips plus a "Missing: ..." summary, and an interactive "Score a new enquiry" form (including cash-buyer funding and email) with a clear result panel and Call/WhatsApp actions. Each card and the form have a **"Generate AI briefing"** button: the briefing is generated at request time via a server route (`/api/briefing`, score recomputed server-side), never frozen into the static page at build time. Demo leads: (Vaishali Nagar, Malviya Nagar, Jagatpura, Mansarovar, C-Scheme) with score bars, reason chips, and next actions that follow the usable preferred channel ("WhatsApp within 1 hour", "Email brochure + follow up in 2 days", or "Get a reachable phone or email first" when there is no usable contact).

## How AI is used — honestly
- **The score is rule-based, not AI/ML.** Weighted signals, every point traceable — a sales manager can audit why a lead is Hot. Rules first because (a) they are explainable to the sales team, (b) there is no closed-deal training data yet to learn weights from, and (c) weights can be calibrated later on real won/lost outcomes, which is when a learned model would earn its place.
- **Hot gate:** Hot requires score >=70 **and** budget fit >=18/25 **and** timeline >=15/20 **and** a reachable phone — an unaffordable, just-exploring or unreachable lead can never be Hot no matter how engaged. (Demo leads use clearly fictional sequential phones so Hot is visible — Aarav 100 Hot, Karan 95 Hot, Priya/Ananya 69 Warm, Rohan 57 Warm, Sneha 14 Cold with no phone.) Gate-held leads show exactly which condition failed. **Intentional: an email-only lead can never be Hot** — Hot means phone/WhatsApp contact within the hour, email is a Warm follow-up channel (also stated in the UI). Leads are ranked **tier-first (Hot > Warm > Cold), then by score**, so a gate-held Warm 83 never outranks a Hot 72.
- **AI-written briefing:** with `GEMINI_API_KEY` set **server-side**, `explainLead()` (in `lib/explain.mjs`, never imported by client code) asks Gemini (`GEMINI_MODEL` env, default `gemini-3.6-flash` — Google retired `gemini-2.0-flash` on 1 Jun 2026) for a 2-sentence rep briefing, with rate limits (per-IP 30/min on `/api/briefing` plus a global Gemini cap of 20 calls/min/process, env-tunable), an 8KB request-body cap and server-side raw-input validation (whitelisted fields, numeric/string caps, score recomputed server-side) so a public demo cannot burn quota, an 8s timeout, and server-side status logging on failure (status + model only, never the key).
- **Fabrication, precisely:** only the deterministic fallback briefing is guaranteed not to fabricate — it is assembled mechanically from the scored signals. The Gemini briefing is *prompt-constrained* to those signals ("use only these, invent nothing") but its output is **not validated**, so it could still err; the UI labels every briefing with its source ("AI-generated briefing (Gemini) — verify before acting" vs "Signal-based briefing", with "AI briefing unavailable right now" when a call failed/timed out) so a rep knows which they are reading. Without a key, over the limit, or on API failure/timeout/empty-or-truncated Gemini output (non-STOP finish reason or overlong text is discarded) it falls back to the deterministic briefing. Not claimed as "Gemini-powered" until exercised with a live key (needs owner approval/key).
- **Roadmap:** calibrate/learn weights from closed-deal outcomes, auto-enrich from chat/WhatsApp, trigger WhatsApp follow-ups for Warm leads.

## Tech stack
Next.js 16 · React 19 · Tailwind CSS · Node test runner. Honestly split: the **UI is TypeScript** (`.tsx` components) while the **scoring/briefing core is plain JavaScript** (`lib/scoring.mjs`, `lib/explain.mjs`, `lib/briefing-label.mjs`) — deliberate, so the core is framework-free, unit-testable with `node:test` without a TS toolchain, and movable into a CRM/API unchanged; the trade-off is `@ts-ignore` on the core imports in the UI rather than shared types.

## How it helps generate more sales
If the working assumption holds: reps contact Hot leads first while intent is highest, Warm leads get structured follow-up on their preferred channel instead of being forgotten, and Cold/unreachable leads stop consuming call time — more site visits from the same enquiry volume, with zero extra ad spend. (No conversion metrics are claimed — this is a prototype on demo data; impact would be measured on real leads against the current process.)

## Run it
```bash
npm install
npm test        # 30 tests, node:test
npm run dev     # http://localhost:3000
# optional AI briefings (server-side only; model defaults to gemini-3.6-flash):
GEMINI_API_KEY=your_key npm run dev
# GEMINI_MODEL=gemini-3.6-flash GEMINI_API_KEY=your_key npm run dev
```

## Limitations (honest)
- Demo data only (6 fictional leads, clearly fictional sequential phones +91-90000-0000x with Call/WhatsApp disabled for demo leads; Sneha has no phone); no CRM/database integration yet.
- Weights are sensible defaults, not learned from SKG's closed deals; the "reps waste hours" problem framing is an assumption to validate.
- Gemini briefing is wired, fallback/rate-limit/timeout-tested with mocks, but not exercised with a live key — no live demo yet; deploy + live-key test need owner approval/key. Gemini output is prompt-constrained, not validated.
- Rate limits are in-memory per process; production would use a shared limiter (e.g. Upstash) keyed by IP/user.
- Email check is a shape check only; it does not prove a mailbox exists.
- No auth/multi-user; single dashboard view.
