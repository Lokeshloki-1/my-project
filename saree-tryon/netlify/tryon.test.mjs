// Run after `npm run build` (needs catalogue.json). The AI is replaced by a local server.
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { after, before, test } from 'node:test'
import { setEnvironmentContext } from '@netlify/blobs'
import { BlobsServer } from '@netlify/blobs/server'

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
let reply, sent, server, blobs, base, tryon
const picture = (extra) => ({ inlineData: { mimeType: 'image/png', data: Buffer.from('result').toString('base64') }, ...extra })

before(async () => {
  server = createServer(async (req, res) => {
    if (req.url.startsWith('/sarees/')) return res.setHeader('content-type', 'image/jpeg').end(JPEG)
    const chunks = []
    for await (const c of req) chunks.push(c)
    sent.push(JSON.parse(Buffer.concat(chunks)))
    res.writeHead(reply.status ?? 200, { 'content-type': 'application/json' }).end(JSON.stringify(reply.body))
  }).listen(0)
  base = `http://127.0.0.1:${server.address().port}`
  blobs = new BlobsServer({ directory: mkdtempSync(`${tmpdir()}/blobs-`), token: 't' })
  const { port } = await blobs.start()
  setEnvironmentContext({ edgeURL: `http://127.0.0.1:${port}`, uncachedEdgeURL: `http://127.0.0.1:${port}`, token: 't', siteID: 's' })
  Object.assign(process.env, { GEMINI_API_KEY: 'k', GOOGLE_GEMINI_BASE_URL: base, TRYON_MONTHLY_LIMIT: '3' })
  tryon = (await import('./functions/tryon.mjs')).default
})
after(() => { server.close(); return blobs.stop() })

function send(over = {}) {
  sent = []
  const form = new FormData()
  for (const [k, v] of Object.entries({ consent: 'yes', saree: 'kanchipuram-maroon.jpg', photo: new Blob([JPEG]), ...over })) form.append(k, v)
  return tryon(new Request(`${base}/api/tryon`, { method: 'POST', body: form }))
}

test('bad requests never reach the AI', async () => {
  for (const [over, code] of [[{ consent: 'no' }, 'consent'], [{ saree: '../x' }, 'no_saree'], [{ photo: new Blob(['hello']) }, 'bad_photo'], [{ photo: new Blob(['']) }, 'bad_photo']]) {
    assert.equal((await (await send(over)).json()).code, code)
    assert.equal(sent.length, 0)
  }
})

test('returns the final picture, explains refusals, and stops at the monthly limit', async () => {
  reply = { body: { candidates: [{ content: { parts: [picture({ thought: true, inlineData: { data: 'ZHJhZnQ=' } }), picture()] } }] } }
  const ok = await send()
  assert.equal(ok.status, 200)
  assert.equal(await ok.text(), 'result')
  assert.match(sent[0].contents[0].parts[0].text, /Maroon Mango Butta/)
  assert.equal(sent[0].contents[0].parts.length, 3)

  reply = { body: { promptFeedback: { blockReason: 'SAFETY' } } }
  assert.equal((await (await send()).json()).code, 'blocked')
  reply = { status: 403, body: { error: { message: 'no' } } }
  assert.equal((await (await send()).json()).code, 'account')
  assert.equal((await (await send()).json()).code, 'limit')
  assert.equal(sent.length, 0)
})
