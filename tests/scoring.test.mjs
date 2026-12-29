import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreLead, rankLeads, isPlausiblePhone, isPlausibleEmail, phoneActions } from "../lib/scoring.mjs";
import { explainLead, geminiModel, _resetRateLimitForTests } from "../lib/explain.mjs";
import { briefingLabel } from "../lib/briefing-label.mjs";
import { SAMPLE_LEADS } from "../lib/leads.mjs";
import { validateBriefingBody, makeRateLimiter, MAX_BODY_BYTES } from "../lib/briefing-request.mjs";

test("demo leads: Aarav/Karan Hot, Sneha phoneless Cold, all demo-flagged", () => {
  const byName = Object.fromEntries(SAMPLE_LEADS.map((l) => [l.name, scoreLead(l)]));
  assert.equal(byName["Aarav Mehta"].score, 100); assert.equal(byName["Aarav Mehta"].tier, "Hot");
  assert.equal(byName["Karan Singh"].score, 95); assert.equal(byName["Karan Singh"].tier, "Hot");
  assert.equal(byName["Priya Sharma"].score, 69); assert.equal(byName["Ananya Joshi"].score, 69);
  assert.equal(byName["Rohan Gupta"].score, 57);
  assert.equal(byName["Sneha Verma"].score, 14); assert.equal(byName["Sneha Verma"].tier, "Cold");
  assert.ok(SAMPLE_LEADS.every((l) => l.demo === true));
  assert.equal(SAMPLE_LEADS[3].phone, ""); // Sneha: no phone by design
  for (const l of SAMPLE_LEADS) if (l.phone) assert.match(l.phone, /^\+91-90000-0000\d$/);
  assert.equal(byName["Aarav Mehta"].gateNote, null);
});
test("cold lead scores <45", () => {
  const r = scoreLead(SAMPLE_LEADS[3]);
  assert.ok(r.score < 45, r.score); assert.equal(r.tier, "Cold");
});
test("score capped at 100", () => {
  const r = scoreLead({ budgetLakh: 999, propertyPriceLakh: 1, timeline: "immediate", loanPreApproved: true, siteVisits: 99, brochureDownloads: 99, replies: 99, phone: "+91-9812345678", preferredChannel: "Call", localityMatch: true, source: "referral" });
  assert.equal(r.score, 100);
});
test("missing fields do not crash", () => {
  const r = scoreLead({ name: "X" }); assert.equal(r.score, 0); assert.equal(r.tier, "Cold");
});
test("explain falls back without API key", async () => {
  delete process.env.GEMINI_API_KEY;
  const s = scoreLead(SAMPLE_LEADS[0]);
  const e = await explainLead(SAMPLE_LEADS[0], s);
  assert.equal(e.source, "deterministic-fallback"); assert.equal(e.fallbackReason, "no-key");
  assert.match(e.text, /Hot/);
});
test("all sample leads rank deterministically", () => {
  const ranked = SAMPLE_LEADS.map(l => scoreLead(l).score);
  assert.equal(ranked.length, 6); assert.ok(Math.max(...ranked) > Math.min(...ranked));
});

test("invalid inputs never produce negative/NaN scores or free points", () => {
  assert.equal(scoreLead({ siteVisits: -10, replies: -5 }).score, 0);
  assert.ok(Number.isFinite(scoreLead({ budgetLakh: NaN, propertyPriceLakh: 100 }).score));
  assert.equal(scoreLead({ budgetLakh: Infinity, propertyPriceLakh: 1 }).reasons[0], "0 budget/price not provided");
  const fake = scoreLead({ phone: "x", preferredChannel: "<script>", timeline: "whenever", source: "mars" });
  assert.equal(fake.score, 0);
  assert.ok(!fake.reasons.join(" ").includes("<script>"));
});
test("every signal is explained, including zeros", () => {
  const r = scoreLead({ name: "X" });
  assert.equal(r.reasons.length, 8);
});
test("explain falls back on API failure and uses header auth on success", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  const s = scoreLead(SAMPLE_LEADS[0]);
  const fail = await explainLead(SAMPLE_LEADS[0], s, async () => ({ ok: false }));
  assert.equal(fail.source, "deterministic-fallback");
  let seenUrl, seenHeaders;
  const ok = await explainLead(SAMPLE_LEADS[0], s, async (url, opts) => {
    seenUrl = url; seenHeaders = opts.headers;
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Call now." }] } }] }) };
  });
  assert.equal(ok.source, "gemini"); assert.equal(ok.text, "Call now.");
  assert.ok(!seenUrl.includes("test-key")); assert.equal(seenHeaders["x-goog-api-key"], "test-key");
  delete process.env.GEMINI_API_KEY;
});

// --- Claude external-review fixes ---
const maxOthers = { timeline: "immediate", funding: "cash", siteVisits: 9, brochureDownloads: 9, replies: 9,
  phone: "+91-9812345678", preferredChannel: "Call", localityMatch: true, source: "referral" };
test("Hot gate: zero budget with everything else maxed is NOT Hot", () => {
  const r = scoreLead({ ...maxOthers, budgetLakh: 10, propertyPriceLakh: 100 });
  assert.ok(r.score >= 70, r.score); assert.equal(r.tier, "Warm"); assert.match(r.gateNote, /held at Warm/);
});
test("Hot gate: exploring timeline is NOT Hot even with full budget", () => {
  const r = scoreLead({ ...maxOthers, budgetLakh: 100, propertyPriceLakh: 100, timeline: "exploring" });
  assert.ok(r.score >= 70, r.score); assert.equal(r.tier, "Warm"); assert.ok(r.gateNote);
});
test("Hot gate passes at budget 18 + timeline 15 exactly", () => {
  const r = scoreLead({ budgetLakh: 85, propertyPriceLakh: 100, timeline: "1-3m", funding: "cash",
    siteVisits: 3, phone: "+91-9812345678", preferredChannel: "Call", localityMatch: true, source: "referral" });
  assert.equal(r.budgetPts, 18); assert.equal(r.timelinePts, 15); assert.equal(r.tier, "Hot"); assert.equal(r.gateNote, null);
});
test("budget ratio boundaries 0.7 / 0.85 / 1.0", () => {
  const at = (b) => scoreLead({ budgetLakh: b, propertyPriceLakh: 100 }).budgetPts;
  assert.equal(at(69), 0); assert.equal(at(70), 10); assert.equal(at(84), 10);
  assert.equal(at(85), 18); assert.equal(at(99), 18); assert.equal(at(100), 25);
});
test("tier boundaries 45 Warm / 44 Cold, 70 gated Warm", () => {
  // 25 budget + 20 timeline = 45 exactly
  assert.equal(scoreLead({ budgetLakh: 100, propertyPriceLakh: 100, timeline: "immediate" }).tier, "Warm");
  // 25 + 15 + 4 source (website) = 44; channel alone earns nothing without contact
  const c = scoreLead({ budgetLakh: 100, propertyPriceLakh: 100, timeline: "1-3m", source: "website" });
  assert.equal(c.score, 44); assert.equal(c.tier, "Cold");
});
test("cash buyer scores same funding points as loan pre-approved", () => {
  const cash = scoreLead({ funding: "cash" }), loan = scoreLead({ funding: "pre-approved" }),
        legacy = scoreLead({ loanPreApproved: true }), none = scoreLead({ funding: "none" });
  assert.equal(cash.score, 15); assert.equal(cash.score, loan.score); assert.equal(cash.score, legacy.score);
  assert.equal(none.score, 0); assert.match(cash.reasons[2], /cash buyer/);
});
test("phone validation rejects repeats and masked demo numbers", () => {
  for (const bad of ["9999999999", "+91-9999999999", "0000000000", "9898989898", "+91-98XXXXXX01", "12345", ""])
    assert.equal(isPlausiblePhone(bad), false, bad);
  assert.equal(isPlausiblePhone("+91-9812345678"), true);
  assert.equal(phoneActions("+91-98XXXXXX01"), null);
  assert.deepEqual(phoneActions("+91-9812345678"),
    { call: "tel:+919812345678", whatsapp: "https://wa.me/919812345678" });
  // fictional demo phone passes format check and earns reachable points;
  // UI disables dialling via demo flag (LeadBoard), scoring counts it
  const demo = scoreLead(SAMPLE_LEADS[0]);
  assert.equal(demo.phoneOk, true);
  assert.ok(!demo.missing.includes("reachable phone"));
});
test("positives/missing split for clean chips", () => {
  const r = scoreLead(SAMPLE_LEADS[3]); // Sneha, cold
  assert.ok(r.positives.every((x) => x.startsWith("+")));
  assert.ok(r.missing.length >= 3); assert.equal(r.reasons.length, 8);
});
test("explain rate limit falls back after quota", async () => {
  process.env.GEMINI_API_KEY = "test-key"; _resetRateLimitForTests();
  const s = scoreLead(SAMPLE_LEADS[0]);
  const okFetch = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Call." }] } }] }) });
  let limited = null;
  for (let i = 0; i < 25; i++) { const e = await explainLead(SAMPLE_LEADS[0], s, okFetch); if (e.rateLimited) { limited = e; break; } }
  assert.ok(limited, "expected rate limit within 25 calls");
  assert.equal(limited.source, "deterministic-fallback");
  delete process.env.GEMINI_API_KEY; _resetRateLimitForTests();
});

// --- Second Claude review fixes ---
test("69/70 boundary: 69 gate-passing is Warm, 70 gate-passing is Hot", () => {
  // 25 budget + 15 timeline + 15 funding + 4 engagement (2 downloads) + 6 phone + 4 channel = 69
  const r69 = scoreLead({ budgetLakh: 100, propertyPriceLakh: 100, timeline: "1-3m", funding: "cash",
    brochureDownloads: 2, phone: "+91-9812345678", preferredChannel: "Call" });
  assert.equal(r69.score, 69); assert.equal(r69.tier, "Warm"); assert.equal(r69.gateNote, null);
  // 25 + 20 + 15 + 6 phone + 4 channel = 70
  const r70 = scoreLead({ budgetLakh: 100, propertyPriceLakh: 100, timeline: "immediate", funding: "cash",
    phone: "+91-9812345678", preferredChannel: "Call" });
  assert.equal(r70.score, 70); assert.equal(r70.tier, "Hot"); assert.equal(r70.gateNote, null);
});
test("unreachable lead can never be Hot, even at max other signals", () => {
  const masked = scoreLead({ ...maxOthers, budgetLakh: 100, propertyPriceLakh: 100, phone: "+91-98XXXXXX01" });
  assert.ok(masked.score >= 70, masked.score); assert.equal(masked.tier, "Warm");
  assert.match(masked.gateNote, /reachable phone/); assert.equal(masked.phoneOk, false);
  const emailOnly = scoreLead({ ...maxOthers, budgetLakh: 100, propertyPriceLakh: 100,
    phone: "", email: "buyer@example.com", preferredChannel: "Email" });
  assert.equal(emailOnly.tier, "Warm"); assert.equal(emailOnly.emailOk, true);
});
test("channel points only with matching contact on file", () => {
  const chan = (lead) => scoreLead(lead).reasons[5];
  assert.match(chan({ preferredChannel: "WhatsApp" }), /^0 .*no matching reachable phone/);
  assert.match(chan({ preferredChannel: "SMS", phone: "+91-98XXXXXX01" }), /^0 /);
  assert.match(chan({ preferredChannel: "Call", phone: "+91-9812345678" }), /^\+4 /);
  assert.match(chan({ preferredChannel: "Email" }), /^0 .*no matching email/);
  assert.match(chan({ preferredChannel: "Email", email: "not-an-email" }), /^0 /);
  assert.match(chan({ preferredChannel: "Email", email: "buyer@example.com" }), /^\+4 /);
  // Email contact does not substitute for phone points
  const emailOnly = scoreLead({ preferredChannel: "Email", email: "buyer@example.com" });
  assert.equal(emailOnly.score, 4); assert.equal(emailOnly.usableChannel, "Email");
  assert.equal(isPlausibleEmail("buyer@example.com"), true);
  assert.equal(isPlausibleEmail("buyer@localhost"), false);
});
test("nextAction follows usable preferred channel, asks for contact if none", () => {
  const warm = { budgetLakh: 100, propertyPriceLakh: 100, timeline: "immediate" }; // 45 = Warm
  assert.match(scoreLead({ ...warm, phone: "+91-9812345678", preferredChannel: "WhatsApp" }).nextAction, /^WhatsApp brochure/);
  assert.match(scoreLead({ ...warm, phone: "+91-9812345678", preferredChannel: "Call" }).nextAction, /^Call within/);
  assert.match(scoreLead({ ...warm, email: "buyer@example.com", preferredChannel: "Email" }).nextAction, /^Email brochure/);
  assert.match(scoreLead({ ...warm, preferredChannel: "WhatsApp" }).nextAction, /Get a reachable phone or email first/);
  const hot = scoreLead({ budgetLakh: 100, propertyPriceLakh: 100, timeline: "immediate", funding: "cash",
    phone: "+91-9812345678", preferredChannel: "WhatsApp" });
  assert.equal(hot.tier, "Hot"); assert.match(hot.nextAction, /^WhatsApp within 1 hour/);
  assert.match(scoreLead({}).nextAction, /Get a reachable phone or email/);
});
test("gemini model defaults to 3.6-flash, env override wins, never 2.0", async () => {
  delete process.env.GEMINI_MODEL;
  assert.equal(geminiModel(), "gemini-3.6-flash");
  process.env.GEMINI_API_KEY = "test-key"; _resetRateLimitForTests();
  const s = scoreLead(SAMPLE_LEADS[0]);
  let seenUrl;
  const okFetch = async (url) => { seenUrl = url;
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Call." }] } }] }) }; };
  await explainLead(SAMPLE_LEADS[0], s, okFetch);
  assert.match(seenUrl, /gemini-3\.6-flash:generateContent/);
  assert.ok(!seenUrl.includes("2.0-flash")); assert.ok(!seenUrl.includes("test-key"));
  process.env.GEMINI_MODEL = "gemini-custom";
  await explainLead(SAMPLE_LEADS[0], s, okFetch);
  assert.match(seenUrl, /gemini-custom:generateContent/);
  delete process.env.GEMINI_MODEL; delete process.env.GEMINI_API_KEY; _resetRateLimitForTests();
});
test("API failure logs status server-side, labels fallback accurately, no key leaked", async () => {
  process.env.GEMINI_API_KEY = "test-key"; _resetRateLimitForTests();
  const s = scoreLead(SAMPLE_LEADS[0]);
  const logs = []; const orig = console.error; console.error = (...a) => logs.push(a.join(" "));
  try {
    const fail = await explainLead(SAMPLE_LEADS[0], s, async () => ({ ok: false, status: 404 }));
    assert.equal(fail.fallbackReason, "api-error");
    const timeout = await explainLead(SAMPLE_LEADS[0], s, async () => {
      const e = new Error("timed out"); e.name = "TimeoutError"; throw e; });
    assert.equal(timeout.fallbackReason, "timeout");
  } finally { console.error = orig; }
  assert.ok(logs.some((l) => l.includes("HTTP 404") && l.includes("gemini-3.6-flash")), logs.join("|"));
  assert.ok(logs.every((l) => !l.includes("test-key")));
  delete process.env.GEMINI_API_KEY; _resetRateLimitForTests();
});
test("briefing labels are clean: never tell end user to set a key", () => {
  assert.equal(briefingLabel({ source: "gemini" }), "AI-generated briefing (Gemini) — verify before acting");
  for (const r of ["no-key", "api-error", "timeout", "rate-limited", "empty-response"]) {
    const label = briefingLabel({ source: "deterministic-fallback", fallbackReason: r });
    assert.ok(!/key/i.test(label), label);
  }
  assert.match(briefingLabel({ source: "deterministic-fallback", fallbackReason: "timeout" }), /unavailable right now/);
  assert.equal(briefingLabel({ source: "deterministic-fallback", fallbackReason: "no-key" }), "Signal-based briefing");
});

// --- Final Claude review fixes ---
test("ranking is tier-first: Warm 83 below Hot 72, Cold last", () => {
  const ranked = rankLeads([
    { name: "warm83", score: 83, tier: "Warm" }, { name: "hot72", score: 72, tier: "Hot" },
    { name: "cold99", score: 99, tier: "Cold" }, { name: "hot90", score: 90, tier: "Hot" },
    { name: "warm50", score: 50, tier: "Warm" }]);
  assert.deepEqual(ranked.map((r) => r.name), ["hot90", "hot72", "warm83", "warm50", "cold99"]);
  // real gate-held Warm outscoring a Hot still ranks below it
  const held = scoreLead({ ...maxOthers, budgetLakh: 10, propertyPriceLakh: 100 });
  const hot = scoreLead({ budgetLakh: 100, propertyPriceLakh: 100, timeline: "immediate", funding: "cash",
    phone: "+91-9812345678", preferredChannel: "Call", source: "portal" });
  assert.equal(held.tier, "Warm"); assert.equal(hot.tier, "Hot");
  assert.equal(rankLeads([held, hot])[0].tier, "Hot");
});
test("email-only never Hot is intentional and gate-noted", () => {
  const r = scoreLead({ ...maxOthers, budgetLakh: 100, propertyPriceLakh: 100,
    phone: "", email: "buyer@example.com", preferredChannel: "Email" });
  assert.ok(r.score >= 70); assert.equal(r.tier, "Warm"); assert.match(r.gateNote, /reachable phone/);
});
test("briefing request validation: shape, caps, whitelist", () => {
  assert.equal(validateBriefingBody(null).status, 400);
  assert.equal(validateBriefingBody({ lead: "x" }).status, 400);
  assert.equal(validateBriefingBody({ lead: [] }).status, 400);
  assert.equal(validateBriefingBody({ lead: { budgetLakh: -1 } }).status, 400);
  assert.equal(validateBriefingBody({ lead: { budgetLakh: 1e9 } }).status, 400);
  assert.equal(validateBriefingBody({ lead: { siteVisits: "3" } }).status, 400);
  assert.equal(validateBriefingBody({ lead: { phone: "9".repeat(121) } }).status, 400);
  const ok = validateBriefingBody({ lead: { name: "A<script>B", budgetLakh: 80, score: 100, tier: "Hot", evil: 1 } });
  assert.equal(ok.lead.budgetLakh, 80); assert.equal(ok.lead.score, undefined);
  assert.equal(ok.lead.evil, undefined); assert.ok(!ok.lead.name.includes("<"));
  assert.equal(MAX_BODY_BYTES, 8192);
});
test("per-client rate limiter caps and recovers after window", () => {
  const allow = makeRateLimiter({ max: 3, windowMs: 60000 });
  assert.ok(allow("1.2.3.4", 0)); assert.ok(allow("1.2.3.4", 1)); assert.ok(allow("1.2.3.4", 2));
  assert.equal(allow("1.2.3.4", 3), false);
  assert.ok(allow("5.6.7.8", 3)); // other client unaffected
  assert.ok(allow("1.2.3.4", 60001)); // window passed
});
test("gemini empty/truncated/blocked output falls back, clean STOP wins", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  const s = scoreLead(SAMPLE_LEADS[0]);
  const mk = (cand) => async () => ({ ok: true, json: async () => ({ candidates: [cand] }) });
  const empty = await explainLead(SAMPLE_LEADS[0], s, mk({ content: { parts: [{ text: "  " }] }, finishReason: "STOP" }));
  assert.equal(empty.fallbackReason, "empty-response");
  const trunc = await explainLead(SAMPLE_LEADS[0], s, mk({ content: { parts: [{ text: "Call this lead becau" }] }, finishReason: "MAX_TOKENS" }));
  assert.equal(trunc.source, "deterministic-fallback"); assert.equal(trunc.fallbackReason, "truncated-response");
  const blocked = await explainLead(SAMPLE_LEADS[0], s, mk({ content: { parts: [{ text: "x" }] }, finishReason: "SAFETY" }));
  assert.equal(blocked.fallbackReason, "truncated-response");
  const long = await explainLead(SAMPLE_LEADS[0], s, mk({ content: { parts: [{ text: "y".repeat(1001) }] }, finishReason: "STOP" }));
  assert.equal(long.fallbackReason, "truncated-response");
  const good = await explainLead(SAMPLE_LEADS[0], s, mk({ content: { parts: [{ text: "Call now. " }, { text: "Offer a visit." }] }, finishReason: "STOP" }));
  assert.equal(good.source, "gemini"); assert.equal(good.text, "Call now. Offer a visit.");
  assert.match(briefingLabel(good), /AI-generated.*verify before acting/);
  assert.match(briefingLabel(trunc), /unavailable right now/);
  delete process.env.GEMINI_API_KEY; _resetRateLimitForTests();
});
