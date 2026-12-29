// Server-side validation + rate limiting for POST /api/briefing.
// Pure/testable; route.ts is a thin wrapper. Defence in depth: the Gemini
// layer has its own global cap (lib/explain.mjs), this adds a per-client
// cap so one caller cannot starve others, plus hard input-size caps so a
// huge/garbage body is rejected before scoring or any prompt is built.
export const MAX_BODY_BYTES = 8192;
const NUM_CAPS = { budgetLakh: 1e7, propertyPriceLakh: 1e7, siteVisits: 1000, brochureDownloads: 1000, replies: 1000 };
const STR_FIELDS = ["timeline", "funding", "phone", "email", "preferredChannel", "source"];
const isPlainObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

// Returns { lead } sanitised, or { error, status }.
export function validateBriefingBody(body) {
  if (!isPlainObject(body) || !isPlainObject(body.lead))
    return { error: "Body must be { lead: {...} }", status: 400 };
  const raw = body.lead;
  const lead = {
    name: typeof raw.name === "string" ? raw.name.replace(/[^\p{L}\p{N} .'-]/gu, "").slice(0, 60).trim() || "This lead" : "This lead",
    localityMatch: raw.localityMatch === true,
    loanPreApproved: raw.loanPreApproved === true,
  };
  for (const [k, cap] of Object.entries(NUM_CAPS)) {
    if (raw[k] === undefined) continue;
    if (!Number.isFinite(raw[k]) || raw[k] < 0 || raw[k] > cap)
      return { error: `${k} must be a number between 0 and ${cap}`, status: 400 };
    lead[k] = raw[k];
  }
  for (const k of STR_FIELDS) {
    if (raw[k] === undefined) continue;
    if (typeof raw[k] !== "string" || raw[k].length > 120)
      return { error: `${k} must be a string of at most 120 characters`, status: 400 };
    lead[k] = raw[k];
  }
  return { lead };
}

// In-memory sliding-window limiter keyed by client id (IP). Per-process;
// production would use a shared store. Returns allow(key, now?).
export function makeRateLimiter({ max = 30, windowMs = 60_000 } = {}) {
  const hits = new Map();
  return function allow(key, now = Date.now()) {
    const k = String(key || "unknown").slice(0, 64);
    const recent = (hits.get(k) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) { hits.set(k, recent); return false; }
    recent.push(now); hits.set(k, recent);
    if (hits.size > 10000) hits.clear(); // crude memory bound
    return true;
  };
}
