// Draws every product picture in img/ from the weave settings in js/catalogue.js.
// Needs Playwright:  node tools/make-pictures.mjs   (run from saree-website/)
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
const { chromium } = createRequire(import.meta.url)('playwright')
const srv = createServer(async (q, r) => {
  if (q.url === '/') return r.setHeader('content-type', 'text/html').end('<!doctype html>')
  try { r.setHeader('content-type', 'text/javascript').end(await readFile('.' + q.url)) } catch { r.writeHead(404).end() }
}).listen(0)
const b = await chromium.launch(), p = await b.newPage()
p.on('pageerror', e => console.error(e.message))
await p.goto(`http://localhost:${srv.address().port}/`)
const only = process.argv[2]
const out = await p.evaluate(async only => {
  const { Silk } = await import('/js/silk.js'), { SAREES } = await import('/js/catalogue.js')
  const res = {}
  const kinds = { hang: [1, 620, 900, 24, .84], drape: [3, 760, 960, 11, .8], curtain: [0, 420, 900, 38, .76] }
  for (const [kind, [mode, w, h, fold, q]] of Object.entries(kinds)) {
    const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2
    const s = new Silk(c, { mode, fold, keep: true })
    SAREES.forEach((x, i) => {
      if (only && x.id !== only) return
      if (kind === 'curtain' && i % 2) return
      s.seed = i * .37 + .2; s.set(x.weave); s.gl.clearColor(0, 0, 0, 0); s.gl.clear(s.gl.COLOR_BUFFER_BIT); s.draw()
      const o = document.createElement('canvas'); o.width = w; o.height = h
      const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, w, h)
      res[`${kind}-${x.id}`] = o.toDataURL('image/webp', q).split(',')[1]
    })
  }
  const { Model } = await import('/tools/model.js'), m = new Model()
  for (const x of SAREES) if (!only || x.id === only) { m.draw(x.weave); res[`worn-${x.id}`] = m.image() }
  return res
}, only)
for (const [n, d] of Object.entries(out)) await writeFile(`img/${n}.webp`, Buffer.from(d, 'base64'))
console.log(Object.keys(out).length, 'pictures')
await b.close(); srv.close()
