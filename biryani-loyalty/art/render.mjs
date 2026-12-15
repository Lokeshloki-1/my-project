// Render every preset in scene.js to art/out/<name>.png (master size).
// Usage: node art/render.mjs [preset ...]
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const { chromium } = createRequire(import.meta.url)('playwright')
const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, 'out')
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage()
page.on('pageerror', (e) => { console.error(e); process.exitCode = 1 })
await page.goto(pathToFileURL(join(here, 'index.html')).href)
const names = process.argv.slice(2).length ? process.argv.slice(2) : await page.evaluate(() => window.PRESET_NAMES)
for (const name of names) {
  const url = await page.evaluate((n) => window.renderPreset(n), name)
  writeFileSync(join(out, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'))
  console.log('rendered', name)
}
await browser.close()
