// Rule-based, explainable lead scoring for real-estate enquiries.
// Honest framing: the SCORE is rules, not ML/AI. Why rules first: every point
// is auditable by a sales manager, there is no closed-deal training data yet to
// learn weights from, and weights can be calibrated later on real outcomes.
// The AI part is the optional Gemini-written rep briefing (lib/explain.mjs,
// server-side only, generated at request time). Inputs are validated/clamped
// and free-text whitelisted. This core is plain JavaScript (.mjs) so it can be
// unit-tested with node:test and reused in a CRM/API; the UI is TypeScript.

export const WEIGHTS = {
  budgetFit: 25, timeline: 20, funding: 15, engagement: 15,
  contactability: 10, localityMatch: 10, sourceQuality: 5,
};
const TIMELINE_POINTS = { immediate: 20, "1-3m": 15, "3-6m": 9, exploring: 3 };
const SOURCE_POINTS = { referral: 5, walkin: 5, website: 4, portal: 3, ad: 1 };
const PHONE_CHANNELS = new Set(["WhatsApp", "Call", "SMS"]);
const CHANNELS = new Set([...PHONE_CHANNELS, "Email"]);
const count = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

// Plausible, unmasked phone: 10-15 digits, not a repeated-digit fake
// (9999999999, 0000000000...), no mask characters. Masked numbers earn no
// contactability points. Fictional demo numbers (+91-90000-0000x) pass this
// format check so demo scoring shows Hot; the UI disables dialling them
// via the demo flag — plausibility here is format, not proof of a real line.
export function isPlausiblePhone(phone) {
  if (typeof phone !== "string" || /[Xx*]/.test(phone)) return false;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return false;
  const national = digits.slice(-10); // strip country code before fake checks
  if (/^(\d)\1+$/.test(national)) return false; // 9999999999, +91-9999999999
  if (/^(\d{2})\1+$/.test(national)) return false; // 9898989898-style repeats
  return true;
}
// Plausible email for the Email channel. Simple shape check only;
// it does not prove the mailbox exists.
export function isPlausibleEmail(email) {
  return typeof email === "string" && email.length <= 254
    && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}
export function phoneActions(phone) {
  if (!isPlausiblePhone(phone)) return null;
  const digits = phone.replace(/\D/g, "");
  return { call: `tel:+${digits}`, whatsapp: `https://wa.me/${digits}` };
}
// Ranking: tier first (Hot > Warm > Cold), then score. A gate-held Warm
// scoring 83 must never outrank a Hot 72 — reps work Hot first, always.
const TIER_RANK = { Hot: 0, Warm: 1, Cold: 2 };
export function rankLeads(scored) {
  return [...scored].sort((a,b)=>(TIER_RANK[a.tier]??3)-(TIER_RANK[b.tier]??3) || b.score-a.score);
}
const isMasked = (phone) => typeof phone === "string" && /[Xx*]/.test(phone);

export function scoreLead(lead = {}) {
  const reasons = [], positives = [], missing = [];
  let score = 0;
  const add = (pts, why, missLabel) => {
    score += pts;
    reasons.push(`${pts > 0 ? "+" : ""}${pts} ${why}`);
    if (pts > 0) positives.push(`+${pts} ${why}`);
    else if (missLabel) missing.push(missLabel);
  };
  const budget = count(lead.budgetLakh), price = count(lead.propertyPriceLakh);
  let budgetPts = 0;
  if (budget > 0 && price > 0) {
    const r = budget / price;
    if (r >= 1) budgetPts = WEIGHTS.budgetFit;
    else if (r >= 0.85) budgetPts = 18;
    else if (r >= 0.7) budgetPts = 10;
    add(budgetPts,
      budgetPts === 25 ? "budget covers property price"
      : budgetPts === 18 ? "budget within 15% of price"
      : budgetPts === 10 ? "budget 70-85% of price (negotiation/loan gap)"
      : "budget well below price",
      budgetPts === 0 ? "budget far below price" : null);
  } else add(0, "budget/price not provided", "budget/price");
  const timelinePts = TIMELINE_POINTS[lead.timeline] ?? 0;
  add(timelinePts,
    TIMELINE_POINTS[lead.timeline] === undefined ? "timeline unknown" : `timeline: ${lead.timeline}`,
    timelinePts === 0 ? "timeline" : null);
  // Funding readiness: cash buyer == loan pre-approved (both can transact now)
  const funding = lead.funding ?? (lead.loanPreApproved === true ? "pre-approved" : "none");
  const funded = funding === "cash" || funding === "pre-approved";
  add(funded ? WEIGHTS.funding : 0,
    funding === "cash" ? "cash buyer (no loan needed)"
    : funded ? "home-loan pre-approved" : "no loan pre-approval / not cash",
    funded ? null : "funding (cash/pre-approval)");
  const eng = Math.min(WEIGHTS.engagement,
    count(lead.siteVisits) * 5 + count(lead.brochureDownloads) * 2 + count(lead.replies) * 3);
  add(eng, "engagement (visits/downloads/replies)", eng === 0 ? "engagement" : null);
  // Contactability: a preferred channel only earns points if the matching
  // contact actually exists — WhatsApp/Call/SMS need a plausible phone,
  // Email needs a plausible email. A preference alone is not contact.
  const phoneOk = isPlausiblePhone(lead.phone);
  const emailOk = isPlausibleEmail(lead.email);
  add(phoneOk ? 6 : 0,
    phoneOk ? "reachable phone"
    : isMasked(lead.phone) ? "phone masked (demo) — not reachable" : "no reachable phone",
    phoneOk ? null : "reachable phone");
  const preferred = CHANNELS.has(lead.preferredChannel) ? lead.preferredChannel : null;
  const channelUsable = preferred !== null
    && (PHONE_CHANNELS.has(preferred) ? phoneOk : emailOk);
  add(channelUsable ? 4 : 0,
    channelUsable ? `preferred channel: ${preferred} (contact on file)`
    : preferred ? `preferred channel: ${preferred} but no matching ${preferred === "Email" ? "email" : "reachable phone"}`
    : "no preferred channel",
    channelUsable ? null : preferred ? `contact for ${preferred}` : "preferred channel");
  add(lead.localityMatch === true ? WEIGHTS.localityMatch : 0,
    lead.localityMatch === true ? "preferred locality matches inventory" : "locality does not match inventory",
    lead.localityMatch === true ? null : "locality match");
  const sp = SOURCE_POINTS[lead.source] ?? 0;
  add(sp, SOURCE_POINTS[lead.source] === undefined ? "source unknown" : `source: ${lead.source}`,
    sp === 0 ? "lead source" : null);

  score = Math.max(0, Math.min(100, Math.round(score)));
  // Hot gate: cannot be Hot on engagement alone, and an unreachable lead
  // can never be Hot — must afford it, be buying soon, AND have a
  // reachable phone a rep can act on within the hour. Intentional: an
  // email-only lead can never be Hot (Hot = contact within the hour by
  // phone/WhatsApp; email is a Warm follow-up channel). See README/UI.
  const gateFails = [];
  if (budgetPts < 18) gateFails.push(`budget fit ≥18/25 (has ${budgetPts})`);
  if (timelinePts < 15) gateFails.push(`timeline ≥15/20 (has ${timelinePts})`);
  if (!phoneOk) gateFails.push("a reachable phone");
  const gatePass = gateFails.length === 0;
  const tier = score >= 70 && gatePass ? "Hot" : score >= 45 ? "Warm" : "Cold";
  const gateNote = score >= 70 && !gatePass
    ? `Score ${score} but held at Warm: Hot also needs ${gateFails.join(", ")}.`
    : null;
  // Next action follows the usable preferred channel; with no usable
  // contact it asks for one instead of pretending a message can be sent.
  const usableChannel = channelUsable ? preferred
    : phoneOk ? "Call" : emailOk ? "Email" : null;
  let nextAction;
  if (tier === "Hot") {
    nextAction = usableChannel === "WhatsApp" ? "WhatsApp within 1 hour; offer site visit this week"
      : usableChannel === "SMS" ? "Text (SMS) within 1 hour; offer site visit this week"
      : "Call within 1 hour; offer site visit this week";
  } else if (tier === "Warm") {
    nextAction = usableChannel === "WhatsApp" ? "WhatsApp brochure + follow up in 2 days"
      : usableChannel === "Call" ? "Call within 1 business day + follow up in 2 days"
      : usableChannel === "SMS" ? "Text (SMS) brochure + follow up in 2 days"
      : usableChannel === "Email" ? "Email brochure + follow up in 2 days"
      : "Get a reachable phone or email first, then send brochure + follow up in 2 days";
  } else {
    nextAction = usableChannel
      ? `Add to nurture list; monthly new-launch update via ${usableChannel}`
      : "Get a reachable phone or email if possible; add to nurture list";
  }
  return { score, tier, reasons, positives, missing, gateNote, budgetPts, timelinePts,
    phoneOk, emailOk, usableChannel, nextAction };
}
