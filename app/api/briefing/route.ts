// Request-time AI briefing. Static page; briefings only on click, never
// frozen at build. Hardened: 8KB body cap, per-IP rate limit (30/min) on
// top of the Gemini global cap, raw-input validation server-side, score
// recomputed from whitelisted fields — client scores/reasons never trusted.
import { NextResponse } from "next/server";
// @ts-ignore - plain JS core, tested with node:test
import { scoreLead } from "../../../lib/scoring.mjs";
// @ts-ignore - server-side only (holds the Gemini key)
import { explainLead } from "../../../lib/explain.mjs";
// @ts-ignore - plain JS, tested with node:test
import { validateBriefingBody, makeRateLimiter, MAX_BODY_BYTES } from "../../../lib/briefing-request.mjs";

export const dynamic = "force-dynamic";
const allow = makeRateLimiter({ max: 30, windowMs: 60_000 });

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!allow(ip)) return NextResponse.json({ error: "Too many briefing requests — try again in a minute" }, { status: 429 });
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) return NextResponse.json({ error: "Request body too large" }, { status: 413 });
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES)
    return NextResponse.json({ error: "Request body too large" }, { status: 413 });
  let body: any;
  try { body = JSON.parse(text); } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const v = validateBriefingBody(body);
  if (v.error) return NextResponse.json({ error: v.error }, { status: v.status });
  const scored = scoreLead(v.lead);
  const explanation = await explainLead(v.lead, scored);
  return NextResponse.json({
    text: explanation.text, source: explanation.source,
    fallbackReason: explanation.fallbackReason ?? null,
    score: scored.score, tier: scored.tier,
  });
}
