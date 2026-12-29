// SERVER-SIDE ONLY. Import from route handlers / server code, never from a
// "use client" component: GEMINI_API_KEY must never reach the browser bundle.
// Briefings are generated at REQUEST time via app/api/briefing/route.ts —
// never at page-build time, so they cannot go stale in a static page.
//
// Rate limiting: simple in-memory sliding-window guard per server process so a
// public demo cannot burn the Gemini quota. It resets on redeploy/restart and
// is per-instance — for production, replace with a shared limiter (e.g. Upstash
// Redis) keyed by IP/user. Over-limit or any failure => deterministic briefing.
const WINDOW_MS = 60_000;
const MAX_CALLS = Number(process.env.GEMINI_MAX_CALLS_PER_MINUTE) || 20;
let callTimes = [];
export function _resetRateLimitForTests() { callTimes = []; }
function allowCall(now = Date.now()) {
  callTimes = callTimes.filter((t) => now - t < WINDOW_MS);
  if (callTimes.length >= MAX_CALLS) return false;
  callTimes.push(now);
  return true;
}

// Model is env-overridable so a retirement is a config change, not a code
// change. Default: gemini-3.6-flash — Google retired gemini-2.0-flash on
// 1 Jun 2026 and names 3.6 Flash as its replacement.
export function geminiModel() {
  return process.env.GEMINI_MODEL || "gemini-3.6-flash";
}

// AI-written briefing layer; deterministic fallback on no key / limit / failure.
// Honesty: only the deterministic fallback is guaranteed not to fabricate —
// it is assembled from the scored signals. The Gemini text is prompt-
// constrained to those signals but its output is NOT validated, so it could
// still err; the UI labels which source produced each briefing.
// Key in header (not URL/logs), 8s timeout, only whitelisted signals in prompt.
// fallbackReason distinguishes no-key / rate-limited / api-error / timeout /
// empty/truncated-response so the UI can label accurately (clean end-user wording,
// never "set a key" for a timeout or API error).
export async function explainLead(lead, scored, fetchImpl = fetch) {
  const name = typeof lead?.name === "string" && lead.name.trim() ? lead.name.trim() : "This lead";
  const fallback = `${name} is ${scored.tier} (${scored.score}/100): ${scored.reasons.join("; ")}.${scored.gateNote ? " " + scored.gateNote : ""} Next: ${scored.nextAction}.`;
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { text: fallback, source: "deterministic-fallback", fallbackReason: "no-key" };
  if (!allowCall()) return { text: fallback, source: "deterministic-fallback", fallbackReason: "rate-limited", rateLimited: true };
  const model = geminiModel();
  try {
    const res = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ contents: [{ parts: [{ text:
          `In 2 sentences, explain to a real-estate sales rep why this lead scored ${scored.score}/100 (${scored.tier}). Use ONLY these signals, invent nothing: ${scored.reasons.join("; ")}. End with the next action: ${scored.nextAction}.` }] }] }) });
    if (!res.ok) {
      // Server log only: status + model, never the key or response body.
      console.error(`Gemini briefing failed: HTTP ${res.status} (model ${model})`);
      return { text: fallback, source: "deterministic-fallback", fallbackReason: "api-error" };
    }
    const data = await res.json();
    const cand = data?.candidates?.[0];
    const text = cand?.content?.parts?.map((x)=>x?.text||"").join("").trim();
    // Empty, blocked or truncated output must never reach a rep as if it
    // were a complete briefing: only a clean STOP with sane-length text wins.
    const finish = cand?.finishReason;
    if (!text) return { text: fallback, source: "deterministic-fallback", fallbackReason: "empty-response" };
    if ((finish && finish !== "STOP") || text.length > 1000) {
      console.error(`Gemini briefing discarded: finishReason=${finish||"unknown"} len=${text.length} (model ${model})`);
      return { text: fallback, source: "deterministic-fallback", fallbackReason: "truncated-response" };
    }
    return { text, source: "gemini" };
  } catch (err) {
    const timedOut = err?.name === "TimeoutError" || err?.name === "AbortError";
    console.error(`Gemini briefing failed: ${timedOut ? "timeout" : "network error"} (model ${model})`);
    return { text: fallback, source: "deterministic-fallback",
      fallbackReason: timedOut ? "timeout" : "api-error" };
  }
}
