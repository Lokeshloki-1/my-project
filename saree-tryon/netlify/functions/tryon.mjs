// Customer photo + saree in, picture out. Nothing is stored except how many pictures were made this month.
import { GoogleGenAI } from '@google/genai'
import { getStore } from '@netlify/blobs'
import sarees from '../catalogue.json' with { type: 'json' }

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-image'
// Every picture uses Netlify credits, which all sites in the team share. Raise this after adding credits.
const MONTHLY_LIMIT = Number(process.env.TRYON_MONTHLY_LIMIT || 12)
const MAX_PHOTO = 4 * 1024 * 1024
const TIMEOUT_MS = 55_000 // Netlify stops a function at 60 seconds

// Same wording as backend/mirror/providers.py
const PROMPT = `Virtual try-on for a saree shop. Image 1 is the customer. Image 2 is one saree: its fabric, border and pallu.
Edit image 1 so the customer is wearing exactly this saree in place of their current clothes.
Keep unchanged: the customer's face, identity, skin tone, hair, body shape, pose, hands, and the background, lighting and framing of the photo.
Drape: traditional nivi style, neat pleats at the waist, border along the hem and pallu edge, pallu falling over the left shoulder, with a modest matching blouse.
Copy the saree's colours, motifs, border width and pallu design as they appear; do not invent a new design.
Return one photorealistic picture.`

const problem = (status, code, message) => Response.json({ code, message }, { status })

/** Count one picture; false when the month is used up. Compare-and-swap, so parallel requests can't both take the last one. */
async function takeOne() {
  const store = getStore({ name: 'usage', consistency: 'strong' })
  const month = new Date().toISOString().slice(0, 7)
  for (let i = 0; i < 8; i++) {
    const now = await store.getWithMetadata(month)
    const used = Number(now?.data ?? 0)
    if (used >= MONTHLY_LIMIT) return false
    const { modified } = await store.set(month, String(used + 1), now ? { onlyIfMatch: now.etag } : { onlyIfNew: true })
    if (modified) return true
  }
  return false
}

export default async (req) => {
  if (!process.env.GEMINI_API_KEY) return problem(503, 'ai_not_connected', 'The AI try-on is not connected yet.')
  let form
  try {
    form = await req.formData()
  } catch {
    return problem(400, 'no_photo', 'Please take or choose a photo first.')
  }
  if (form.get('consent') !== 'yes') return problem(400, 'consent', 'We need your permission before we can use your photo.')
  const saree = sarees.find((s) => s.id === form.get('saree'))
  if (!saree) return problem(404, 'no_saree', 'This saree is no longer in the collection.')
  const photo = form.get('photo')
  if (!photo || typeof photo === 'string') return problem(400, 'no_photo', 'Please take or choose a photo first.')
  const person = Buffer.from(await photo.arrayBuffer())
  if (person.length < 3 || person.length > MAX_PHOTO || person.readUIntBE(0, 3) !== 0xffd8ff) {
    return problem(400, 'bad_photo', 'We could not read this picture. Please take a new photo.')
  }

  const cloth = await fetch(new URL(saree.image, req.url))
  if (!cloth.ok) return problem(500, 'bad_saree', "This saree's picture has a problem. Please choose another saree.")
  const clothData = Buffer.from(await cloth.arrayBuffer()).toString('base64')
  if (!(await takeOne())) return problem(429, 'limit', "This month's virtual try-ons are finished. Please ask our staff.")

  const facts = [saree.name, saree.colour, saree.fabric, saree.details].filter(Boolean).join(', ')
  try {
    const result = await new GoogleGenAI({}).models.generateContent({
      model: MODEL,
      contents: [{
        role: 'user',
        parts: [
          { text: `${PROMPT}\nSaree details: ${facts}.` },
          { inlineData: { mimeType: 'image/jpeg', data: person.toString('base64') } },
          { inlineData: { mimeType: cloth.headers.get('content-type') || 'image/jpeg', data: clothData } },
        ],
      }],
      config: { responseModalities: ['IMAGE'], abortSignal: AbortSignal.timeout(TIMEOUT_MS) },
    })
    const candidate = result.candidates?.[0]
    const picture = candidate?.content?.parts?.find((p) => p.inlineData && !p.thought)?.inlineData
    if (picture) {
      return new Response(Buffer.from(picture.data, 'base64'), {
        headers: { 'Content-Type': picture.mimeType || 'image/png', 'Cache-Control': 'no-store' },
      })
    }
    const reason = result.promptFeedback?.blockReason ?? candidate?.finishReason ?? 'no picture'
    console.warn('no picture:', reason)
    if (result.promptFeedback?.blockReason || /SAFETY|PROHIBITED|BLOCKLIST|RECITATION/.test(reason)) {
      return problem(502, 'blocked', 'The AI service declined this picture. Please try a clear photo of one fully dressed adult.')
    }
  } catch (e) {
    console.error('AI request failed:', e.name, e.status, String(e.message).slice(0, 300))
    if (e.name === 'AbortError' || e.name === 'TimeoutError') return problem(504, 'timeout', 'This took too long, so we stopped it. Please try again.')
    if (e.status === 429) return problem(502, 'busy', 'The AI service is busy right now. Please try again in a minute.')
    if ([401, 402, 403].includes(e.status)) return problem(502, 'account', 'The AI service refused our account. Please tell our staff.')
  }
  return problem(502, 'service', 'The AI service had a problem. Please try again.')
}

export const config = {
  path: '/api/tryon',
  method: 'POST',
  rateLimit: { windowSize: 60, windowLimit: 5, aggregateBy: ['ip', 'domain'] },
}
