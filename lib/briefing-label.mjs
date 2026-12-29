// Clean end-user label for a briefing's source. Pure and client-safe
// (no key, no fetch) so UI components and tests can both import it.
// Never tells an end user to "set a key" — that is an operator concern,
// and it would be wrong for timeout/API-error fallbacks anyway.
export function briefingLabel(result) {
  if (!result) return "";
  if (result.source === "gemini") return "AI-generated briefing (Gemini) — verify before acting";
  if (result.fallbackReason === "api-error" || result.fallbackReason === "timeout"
      || result.fallbackReason === "empty-response" || result.fallbackReason === "truncated-response" || result.fallbackReason === "rate-limited") {
    return "Signal-based briefing (AI briefing unavailable right now)";
  }
  return "Signal-based briefing";
}
