// The clone's answers. GET says whether a Gemini key is set; POST {q, history} answers.
import "../lib/window.mjs";
import "../../portfolio/data.js";
import "../../portfolio/prompt.js";
import { gemini, hasKey, ownPage, fail } from "../lib/gemini.mjs";

export default async (req) => {
  if (req.method === "GET") return Response.json({ ready: hasKey() }, { headers: { "cache-control": "no-store" } });
  if (!ownPage(req)) return new Response(null, { status: 403 });
  if (!hasKey()) return Response.json({ error: "no key" }, { status: 503 });
  const body = await req.json().catch(() => null);
  const q = typeof body?.q === "string" ? body.q.trim().slice(0, 500) : "";
  if (!q) return Response.json({ error: "empty" }, { status: 400 });
  const history = (Array.isArray(body.history) ? body.history : []).slice(-6)
    .filter((h) => Array.isArray(h) && h.length === 2)
    .map((h) => h.map((s) => String(s).slice(0, 900)));
  try {
    const out = await gemini(["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-flash-latest"], {
      contents: [{ role: "user", parts: [{ text: globalThis.buildPrompt(q, history) }] }],
      generationConfig: { maxOutputTokens: 2048 },
    });
    const text = (out.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("").trim();
    if (!text) throw new Error("no text");
    return Response.json({ text });
  } catch (e) { return fail(e); }
};

export const config = {
  path: "/api/ask",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 30 },
};
