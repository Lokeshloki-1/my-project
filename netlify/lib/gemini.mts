// Calls Gemini with the key kept on the server. Tries the next model if one is unknown, busy or out of quota.
const env = (k: string): string | undefined => (globalThis as any).Netlify?.env.get(k);
export const hasKey = () => !!env("GEMINI_API_KEY");

export async function gemini(models: string[], body: unknown): Promise<any> {
  let last = 500;
  for (const model of models) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env("GEMINI_API_KEY") || "" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25000),
    }).catch((e) => { console.error(model, e?.name); return null; });
    if (!res) { last = 504; continue; }
    if (res.ok) return res.json();
    last = res.status;
    console.error(model, res.status, (await res.text()).slice(0, 300));
    if (![404, 429, 500, 503].includes(res.status)) break;
  }
  throw Object.assign(new Error("gemini"), { status: last });
}

// only our own page may use these: they spend the owner's quota
export const ownPage = (req: Request) => (req.headers.get("sec-fetch-site") || "same-origin") === "same-origin";
export const fail = (e: any) => Response.json({ error: e?.status === 429 ? "busy" : "failed" }, { status: e?.status === 429 ? 429 : 502 });
