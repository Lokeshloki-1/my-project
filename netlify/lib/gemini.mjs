// Calls Gemini with the key kept on the server. Plain JavaScript, so server.mjs runs it on any Node from 18 up.
const API = "https://generativelanguage.googleapis.com/v1beta/";
const key = () => (globalThis.Netlify?.env.get("GEMINI_API_KEY") || "").trim();
export const hasKey = () => !!key();

async function call(path, body, ms = 25000) {
  const res = await fetch(API + path, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", "x-goog-api-key": key() },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(ms),
  }).catch((e) => { console.error("Gemini could not be reached:", e?.cause?.code || e?.name); return null; });
  if (!res) return { status: 504 };
  const data = await res.json().catch(() => ({}));
  if (!res.ok) console.error("Gemini said no:", path.split(":")[0], res.status, data.error?.message || "");
  return { status: res.status, data, message: data.error?.message || "" };
}

// Tries the next model if one is unknown, busy or out of quota; if none is known, asks Gemini which ones there are.
export async function gemini(models, body, speech = false) {
  let last, unknown = 0;
  const tryOne = async (m) => {
    last = await call(`models/${m}:generateContent`, body, 14000);
    if (last.status === 400 && body.generationConfig?.thinkingConfig && /think/i.test(last.message)) {      // this model cannot be told how long to think
      const { thinkingConfig, ...rest } = body.generationConfig; last = await call(`models/${m}:generateContent`, { ...body, generationConfig: rest }, 14000);
    }
    return last.status === 200;
  };
  for (const m of models) {
    if (await tryOne(m)) return last.data;
    if (last.status === 404) unknown++;
    if (![404, 429, 500, 503, 504].includes(last.status)) break;
  }
  if (unknown === models.length) {
    const list = ((await call("models?pageSize=1000")).data?.models || [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent")).map((m) => m.name.replace("models/", ""))
      .filter((n) => /flash/.test(n) && /tts/.test(n) === speech && !/image|live|audio|embedding/.test(n));
    if (list.length && await tryOne(list[list.length - 1])) return last.data;
  }
  throw Object.assign(new Error("gemini"), last);
}

export const checkKey = () => call("models?pageSize=1", null, 10000);

// only our own page may use these: they spend the owner's quota
export const ownPage = (req) => (req.headers.get("sec-fetch-site") || "same-origin") === "same-origin";
export function fail(e) {
  const bad = [401, 403].includes(e?.status) || /api key/i.test(e?.message);
  const error = bad ? "key" : e?.status === 429 ? "busy" : e?.status === 504 ? "offline" : "failed";
  return Response.json({ error }, { status: error === "busy" ? 429 : 502 });
}
