// Gemini's voice: GET ?text=...&voice=Charon gives a WAV (POST {text, voice} for long lines). The same line again comes from Netlify's cache.
import { gemini, hasKey, ownPage, fail } from "../lib/gemini.mjs";

const VOICES = ["Charon", "Algenib", "Orus", "Fenrir", "Aoede"];

// Gemini may send a finished WAV or bare 16-bit samples; browsers need the WAV
export function toWav(data, mime = "") {
  if (String.fromCharCode(...data.subarray(0, 4)) === "RIFF") return data;
  const rate = +(/rate=(\d+)/.exec(mime)?.[1] || 24000);
  const out = new Uint8Array(44 + data.length), v = new DataView(out.buffer);
  const word = (at, s) => [...s].forEach((c, i) => (out[at + i] = c.charCodeAt(0)));
  word(0, "RIFF"); v.setUint32(4, 36 + data.length, true); word(8, "WAVEfmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, "data"); v.setUint32(40, data.length, true);
  out.set(data, 44);
  return out;
}

export default async (req) => {
  if (!ownPage(req)) return new Response(null, { status: 403 });
  if (!hasKey()) return Response.json({ error: "no key" }, { status: 503 });
  const p = req.method === "POST" ? await req.json().catch(() => ({})) : Object.fromEntries(new URL(req.url).searchParams);
  const text = String(p.text || "").trim(), voice = p.voice || VOICES[0];
  if (!text || text.length > 1700 || !VOICES.includes(voice)) return Response.json({ error: "bad request" }, { status: 400 });
  try {
    const out = await gemini(["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview"], {
      contents: [{ role: "user", parts: [{ text: `Say in a ${voice === "Aoede" ? "warm, bright, friendly woman's" : "deep, calm, friendly man's"} voice, fluently, with the natural accent of a native speaker of the language it is written in: ${text}` }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
    }, true);
    const a = out.candidates?.[0]?.content?.parts?.find((x) => x.inlineData)?.inlineData;
    if (!a) throw new Error("no audio");
    return new Response(toWav(Buffer.from(a.data, "base64"), a.mimeType), {
      headers: { "content-type": "audio/wav", "cache-control": "public, max-age=86400", "netlify-cdn-cache-control": "public, durable, max-age=2592000", "netlify-vary": "query=text|voice" },
    });
  } catch (e) { return fail(e); }
};

export const config = {
  path: "/api/voice",
  rateLimit: { action: "rate_limit", aggregateBy: ["ip", "domain"], windowSize: 60, windowLimit: 40 },
};
