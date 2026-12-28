// Build step: turns the sarees folder + sarees.csv into website files and a list the functions can import.
// Same rules as backend/mirror/catalogue.py.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { extname, parse as parsePath } from 'node:path'
import { parse } from 'csv-parse/sync'

const here = (p) => new URL(p, import.meta.url)
const table = here('../sarees/sarees.csv')
const rows = existsSync(table) ? parse(readFileSync(table), { columns: true, bom: true, trim: true, skip_empty_lines: true, relax_column_count: true }) : []
const pictures = readdirSync(here('../sarees/')).filter((f) => ['.jpg', '.jpeg', '.png', '.webp'].includes(extname(f).toLowerCase()))
const listed = rows.filter((r) => pictures.includes(r.photo))
const extra = pictures.filter((p) => !listed.some((r) => r.photo === p)).sort().map((photo) => ({ photo }))

const sarees = [...listed, ...extra].map((r) => ({
  id: r.photo,
  name: r.name || parsePath(r.photo).name.replace(/[-_]+/g, ' ').trim().replace(/^./, (c) => c.toUpperCase()),
  category: r.category ?? '',
  price: (r.price ?? '').replace(/[^\d.]/g, ''),
  colour: r.colour ?? '',
  fabric: r.fabric ?? '',
  details: r.details ?? '',
  image: `/sarees/${encodeURIComponent(r.photo)}`,
}))
mkdirSync(here('../frontend/dist/sarees/'), { recursive: true })
for (const s of sarees) cpSync(here(`../sarees/${encodeURIComponent(s.id)}`), here(`../frontend/dist/sarees/${encodeURIComponent(s.id)}`))
writeFileSync(here('./catalogue.json'), JSON.stringify(sarees, null, 1))
console.log(`${sarees.length} sarees`)
