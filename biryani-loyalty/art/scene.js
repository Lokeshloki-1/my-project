// Procedural art for the Saffron & Leaf loyalty app.
// Every image is drawn here on a <canvas>: no photos, no stock, no text.
// render.mjs opens art/index.html in headless Chromium, calls renderPreset(name)
// and saves the canvas as PNG; make-images.py then makes the sized WebP/JPEG files.

const PAL = {
  charcoal: '#15110e',
  cream: '#f6ecd9',
  saffron: '#e8a33d',
  copper: '#b5652f',
  leaf: '#2f5a35',
}

// ---------- helpers ----------
function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
let R = mulberry(1)
const rand = (a = 0, b = 1) => a + (b - a) * R()
const pick = (arr) => arr[Math.floor(R() * arr.length)]
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const lerp = (a, b, t) => a + (b - a) * t

function makeNoise(seed, cells = 8) {
  const r = mulberry(seed)
  const g = []
  for (let i = 0; i < (cells + 2) * (cells + 2); i++) g.push(r())
  const at = (x, y) => g[y * (cells + 2) + x]
  const sm = (t) => t * t * (3 - 2 * t)
  return (u, v) => { // u,v in 0..1
    const x = clamp(u, 0, 0.9999) * cells, y = clamp(v, 0, 0.9999) * cells
    const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi)
    return lerp(lerp(at(xi, yi), at(xi + 1, yi), xf), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), xf), yf)
  }
}

function hex(h) {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
function mix(a, b, t) {
  const A = typeof a === 'string' ? hex(a) : a, B = typeof b === 'string' ? hex(b) : b
  return [lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]
}
function rgb(c, a = 1, k = 1) {
  return `rgba(${clamp(c[0] * k, 0, 255) | 0},${clamp(c[1] * k, 0, 255) | 0},${clamp(c[2] * k, 0, 255) | 0},${a})`
}

function layer(W, H) {
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  return [c, c.getContext('2d')]
}

// ---------- backdrop ----------
function backdrop(ctx, W, H, o = {}) {
  const horizon = o.horizon ?? H * 0.42
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#120e0b')
  const hz = clamp(horizon / H, 0, 0.97)
  g.addColorStop(hz, '#1d1611')
  g.addColorStop(hz + 0.02, '#2a2019')
  g.addColorStop(1, '#100c09')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  // warm restaurant bokeh in the back, kept away from the text side
  const [bc, b] = layer(W, H)
  const n = o.bokeh ?? 26
  for (let i = 0; i < n; i++) {
    const x = W * (o.bokehFrom ?? 0.45) + rand(0, W * (1 - (o.bokehFrom ?? 0.45)))
    const y = rand(-0.05, 0.85) * horizon
    const r = rand(0.012, 0.05) * Math.max(W, H)
    const gg = b.createRadialGradient(x, y, 0, x, y, r)
    const col = pick([[255, 176, 92], [255, 140, 60], [255, 205, 140]])
    gg.addColorStop(0, rgb(col, rand(0.10, 0.28)))
    gg.addColorStop(0.75, rgb(col, rand(0.06, 0.14)))
    gg.addColorStop(1, rgb(col, 0))
    b.fillStyle = gg
    b.beginPath(); b.arc(x, y, r, 0, Math.PI * 2); b.fill()
  }
  ctx.save()
  ctx.filter = `blur(${Math.round(W * 0.004)}px)`
  ctx.globalCompositeOperation = 'screen'
  ctx.drawImage(bc, 0, 0)
  ctx.restore()

  // table: dark teak with long grain lines
  ctx.save()
  ctx.beginPath(); ctx.rect(0, horizon, W, H - horizon); ctx.clip()
  for (let i = 0; i < 260; i++) {
    const y = horizon + Math.pow(R(), 0.8) * (H - horizon)
    ctx.strokeStyle = R() < 0.5 ? `rgba(0,0,0,${rand(0.05, 0.18)})` : `rgba(150,96,56,${rand(0.02, 0.07)})`
    ctx.lineWidth = rand(1, 4) * (W / 2400) * (1 + (y - horizon) / H)
    ctx.beginPath()
    ctx.moveTo(-10, y)
    const amp = rand(1, 6)
    for (let x = 0; x <= W + 40; x += 40) ctx.lineTo(x, y + Math.sin(x * 0.004 + i) * amp)
    ctx.stroke()
  }
  ctx.restore()

  // key light from the upper right
  const lx = W * (o.lightX ?? 0.8), ly = H * (o.lightY ?? 0.15)
  const kg = ctx.createRadialGradient(lx, ly, 0, lx, ly, Math.max(W, H) * 0.75)
  kg.addColorStop(0, 'rgba(255,168,84,0.30)')
  kg.addColorStop(0.45, 'rgba(214,112,40,0.10)')
  kg.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = kg; ctx.fillRect(0, 0, W, H); ctx.restore()
}

// ---------- banana leaf ----------
function bananaLeaf(ctx, cx, cy, len, wid, angle, tilt = 0.5, o = {}) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(1, tilt)
  ctx.rotate(angle)
  const half = len / 2
  // outline: one side a little wider than the other, a few torn notches
  const edge = (side) => {
    const pts = []
    for (let i = 0; i <= 60; i++) {
      const t = i / 60
      const x = -half + t * len
      let w = wid * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.55) * (side > 0 ? 0.52 : 0.48)
      if (R() < 0.05 && t > 0.1 && t < 0.9) w *= 0.86
      pts.push([x, side * w])
    }
    return pts
  }
  const top = edge(-1), bot = edge(1)
  const path = new Path2D()
  path.moveTo(top[0][0], top[0][1])
  top.forEach(p => path.lineTo(p[0], p[1]))
  bot.reverse().forEach(p => path.lineTo(p[0], p[1]))
  path.closePath()

  // shadow on the table
  ctx.save()
  ctx.filter = `blur(${Math.round(wid * 0.05)}px)`
  ctx.translate(wid * 0.03, wid * 0.08)
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.fill(path)
  ctx.restore()

  ctx.save()
  ctx.clip(path)
  const g = ctx.createLinearGradient(0, -wid / 2, 0, wid / 2)
  const dark = o.dark ?? '#16301b', mid = o.mid ?? '#2f5a35', lite = o.lite ?? '#4f7d45'
  g.addColorStop(0, dark); g.addColorStop(0.3, mid); g.addColorStop(0.48, lite)
  g.addColorStop(0.52, mid); g.addColorStop(0.8, '#264b2c'); g.addColorStop(1, dark)
  ctx.fillStyle = g
  ctx.fillRect(-half, -wid, len, wid * 2)
  // parallel veins running out from the midrib
  for (let x = -half; x < half; x += wid * 0.018) {
    for (const s of [-1, 1]) {
      ctx.strokeStyle = R() < 0.5 ? `rgba(10,30,14,${rand(0.15, 0.35)})` : `rgba(150,190,120,${rand(0.05, 0.14)})`
      ctx.lineWidth = rand(0.6, 1.8) * wid / 600
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.quadraticCurveTo(x + s * 0 + wid * 0.12, s * wid * 0.2, x + wid * 0.32, s * wid * 0.6)
      ctx.stroke()
    }
  }
  // soft sheen
  const sh = ctx.createLinearGradient(-half, -wid * 0.3, half, wid * 0.2)
  sh.addColorStop(0, 'rgba(255,220,150,0)')
  sh.addColorStop(0.55, 'rgba(255,214,140,0.16)')
  sh.addColorStop(0.75, 'rgba(255,214,140,0)')
  ctx.fillStyle = sh
  ctx.fillRect(-half, -wid, len, wid * 2)
  ctx.restore()

  // midrib
  ctx.strokeStyle = 'rgba(176,196,120,0.55)'
  ctx.lineWidth = wid * 0.018
  ctx.beginPath(); ctx.moveTo(-half * 0.98, 0); ctx.lineTo(half * 0.98, 0); ctx.stroke()
  ctx.strokeStyle = 'rgba(30,50,20,0.5)'
  ctx.lineWidth = wid * 0.006
  ctx.beginPath(); ctx.moveTo(-half * 0.98, wid * 0.01); ctx.lineTo(half * 0.98, wid * 0.01); ctx.stroke()
  ctx.restore()
}

// ---------- whole spices ----------
function starAnise(ctx, x, y, r, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot)
  for (let i = 0; i < 8; i++) {
    ctx.save(); ctx.rotate(i * Math.PI / 4 + rand(-0.08, 0.08))
    const L = r * rand(0.85, 1.05)
    const g = ctx.createLinearGradient(0, -r * 0.2, 0, r * 0.2)
    g.addColorStop(0, '#3a1a0c'); g.addColorStop(0.5, '#7a3d1a'); g.addColorStop(1, '#2b1208')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(r * 0.12, 0)
    ctx.quadraticCurveTo(L * 0.5, -r * 0.26, L, -r * 0.03)
    ctx.quadraticCurveTo(L * 0.5, r * 0.26, r * 0.12, 0)
    ctx.fill()
    ctx.fillStyle = '#b8743a'
    ctx.beginPath(); ctx.ellipse(L * 0.6, 0, r * 0.1, r * 0.06, 0, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = 'rgba(255,190,120,0.35)'; ctx.lineWidth = r * 0.03
    ctx.beginPath(); ctx.moveTo(L * 0.3, -r * 0.1); ctx.quadraticCurveTo(L * 0.6, -r * 0.16, L * 0.9, -r * 0.05); ctx.stroke()
    ctx.restore()
  }
  ctx.fillStyle = '#2a1208'
  ctx.beginPath(); ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

function cardamom(ctx, x, y, r, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot)
  const g = ctx.createLinearGradient(0, -r * 0.5, 0, r * 0.5)
  g.addColorStop(0, '#a9b97a'); g.addColorStop(0.45, '#7d9150'); g.addColorStop(1, '#3d4d24')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(-r, 0)
  ctx.bezierCurveTo(-r * 0.6, -r * 0.62, r * 0.6, -r * 0.62, r * 1.05, 0)
  ctx.bezierCurveTo(r * 0.6, r * 0.62, -r * 0.6, r * 0.62, -r, 0)
  ctx.fill()
  ctx.strokeStyle = 'rgba(40,55,20,0.45)'; ctx.lineWidth = r * 0.05
  for (const s of [-0.22, 0, 0.22]) {
    ctx.beginPath(); ctx.moveTo(-r * 0.85, s * r); ctx.quadraticCurveTo(0, s * r * 1.9, r * 0.9, s * r * 0.3); ctx.stroke()
  }
  ctx.fillStyle = '#5a5a30'
  ctx.beginPath(); ctx.arc(r * 1.05, 0, r * 0.08, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

function cinnamon(ctx, x, y, len, w, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot)
  const g = ctx.createLinearGradient(0, -w / 2, 0, w / 2)
  g.addColorStop(0, '#3e1c0c'); g.addColorStop(0.3, '#a45a2a'); g.addColorStop(0.55, '#7a3e1a'); g.addColorStop(1, '#2a1208')
  ctx.fillStyle = g
  ctx.fillRect(-len / 2, -w / 2, len, w)
  ctx.strokeStyle = 'rgba(30,12,4,0.4)'; ctx.lineWidth = w * 0.05
  for (let i = 0; i < 6; i++) {
    const yy = rand(-w / 2.5, w / 2.5)
    ctx.beginPath(); ctx.moveTo(-len / 2, yy); ctx.lineTo(len / 2, yy + rand(-2, 2)); ctx.stroke()
  }
  // rolled end
  ctx.fillStyle = '#5a2a10'
  ctx.beginPath(); ctx.ellipse(len / 2, 0, w * 0.18, w / 2, 0, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = '#c07a40'; ctx.lineWidth = w * 0.06
  ctx.beginPath(); ctx.ellipse(len / 2, 0, w * 0.12, w * 0.36, 0, -1.2, 3.6); ctx.stroke()
  ctx.beginPath(); ctx.ellipse(len / 2, 0, w * 0.06, w * 0.18, 0, -1.2, 3.6); ctx.stroke()
  ctx.restore()
}

function chilli(ctx, x, y, len, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot)
  const w = len * 0.16
  const g = ctx.createLinearGradient(0, -w, 0, w)
  g.addColorStop(0, '#5a0c06'); g.addColorStop(0.35, '#b52a16'); g.addColorStop(0.6, '#8a1a0c'); g.addColorStop(1, '#3a0603')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(0, -w * 0.6)
  ctx.bezierCurveTo(len * 0.4, -w * 0.9, len * 0.8, -w * 0.2, len, w * 0.5)
  ctx.bezierCurveTo(len * 0.75, w * 0.4, len * 0.4, w * 0.8, 0, w * 0.6)
  ctx.closePath(); ctx.fill()
  ctx.strokeStyle = 'rgba(255,170,130,0.45)'; ctx.lineWidth = w * 0.18
  ctx.beginPath(); ctx.moveTo(len * 0.1, -w * 0.35); ctx.bezierCurveTo(len * 0.4, -w * 0.6, len * 0.6, -w * 0.3, len * 0.75, 0); ctx.stroke()
  ctx.fillStyle = '#4b4a20'
  ctx.beginPath(); ctx.ellipse(-w * 0.2, 0, w * 0.35, w * 0.6, 0, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = '#5c5a28'; ctx.lineWidth = w * 0.22
  ctx.beginPath(); ctx.moveTo(-w * 0.4, 0); ctx.quadraticCurveTo(-w * 1.2, -w * 0.4, -w * 1.6, w * 0.3); ctx.stroke()
  ctx.restore()
}

function clove(ctx, x, y, s, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot)
  ctx.strokeStyle = '#3b1a0b'; ctx.lineWidth = s * 0.22; ctx.lineCap = 'round'
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(s, 0); ctx.stroke()
  ctx.fillStyle = '#4a2210'
  ctx.beginPath(); ctx.arc(s * 1.1, 0, s * 0.22, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

function bayLeaf(ctx, x, y, len, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot)
  const w = len * 0.22
  const g = ctx.createLinearGradient(0, -w, 0, w)
  g.addColorStop(0, '#8f8a4a'); g.addColorStop(0.5, '#6a6a34'); g.addColorStop(1, '#3a3a1a')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.quadraticCurveTo(len * 0.5, -w * 1.2, len, 0)
  ctx.quadraticCurveTo(len * 0.5, w * 1.2, 0, 0)
  ctx.fill()
  ctx.strokeStyle = 'rgba(220,210,150,0.4)'; ctx.lineWidth = len * 0.012
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len * 0.95, 0); ctx.stroke()
  ctx.restore()
}

function pepper(ctx, x, y, r) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r)
  g.addColorStop(0, '#5a4a3a'); g.addColorStop(1, '#120c08')
  ctx.fillStyle = g
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
}

function scatterSpices(ctx, items, s, blur = 0) {
  ctx.save()
  if (blur) ctx.filter = `blur(${blur}px)`
  for (const it of items) {
    // contact shadow
    ctx.save()
    ctx.fillStyle = 'rgba(0,0,0,0.45)'
    ctx.filter = `blur(${Math.max(2, s * 0.012) + blur}px)`
    ctx.beginPath(); ctx.ellipse(it.x + s * 0.01, it.y + s * 0.012, s * (it.k === 'cinnamon' ? 0.17 : 0.06), s * 0.025, it.r || 0, 0, Math.PI * 2); ctx.fill()
    ctx.restore()
    const r = it.r ?? rand(0, Math.PI * 2)
    if (it.k === 'anise') starAnise(ctx, it.x, it.y, s * 0.07 * (it.z || 1), r)
    if (it.k === 'cardamom') cardamom(ctx, it.x, it.y, s * 0.035 * (it.z || 1), r)
    if (it.k === 'cinnamon') cinnamon(ctx, it.x, it.y, s * 0.36 * (it.z || 1), s * 0.05 * (it.z || 1), r)
    if (it.k === 'chilli') chilli(ctx, it.x, it.y, s * 0.2 * (it.z || 1), r)
    if (it.k === 'clove') clove(ctx, it.x, it.y, s * 0.042 * (it.z || 1), r)
    if (it.k === 'bay') bayLeaf(ctx, it.x, it.y, s * 0.24 * (it.z || 1), r)
    if (it.k === 'pepper') pepper(ctx, it.x, it.y, s * 0.012 * (it.z || 1))
  }
  ctx.restore()
}

// ---------- the handi of biryani ----------
function handi(ctx, o) {
  const { cx, cy, rx } = o
  const tilt = o.tilt ?? 0.34
  const ry = rx * tilt
  const depth = o.depth ?? rx * 0.62
  const rim = rx * 0.07

  // contact shadow
  ctx.save()
  ctx.filter = `blur(${Math.round(rx * 0.07)}px)`
  ctx.fillStyle = 'rgba(0,0,0,0.75)'
  ctx.beginPath(); ctx.ellipse(cx + rx * 0.06, cy + depth + ry * 0.15, rx * 1.1, ry * 0.75, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()

  // body
  if (depth > 0) {
    const body = new Path2D()
    body.moveTo(cx - rx, cy)
    body.bezierCurveTo(cx - rx * 0.97, cy + depth * 0.14, cx - rx * 1.2, cy + depth * 0.26, cx - rx * 1.17, cy + depth * 0.58)
    body.bezierCurveTo(cx - rx * 1.12, cy + depth * 0.94, cx - rx * 0.62, cy + depth * 1.05, cx, cy + depth * 1.05)
    body.bezierCurveTo(cx + rx * 0.62, cy + depth * 1.05, cx + rx * 1.12, cy + depth * 0.94, cx + rx * 1.17, cy + depth * 0.58)
    body.bezierCurveTo(cx + rx * 1.2, cy + depth * 0.26, cx + rx * 0.97, cy + depth * 0.14, cx + rx, cy)
    body.ellipse(cx, cy, rx, ry, 0, 0, Math.PI, false)
    ctx.save()
    const g = ctx.createLinearGradient(cx - rx * 1.2, 0, cx + rx * 1.2, 0)
    g.addColorStop(0, '#1e0d05'); g.addColorStop(0.18, '#5a2c12'); g.addColorStop(0.42, '#8f4a22')
    g.addColorStop(0.62, '#c47a42'); g.addColorStop(0.7, '#f3c08a'); g.addColorStop(0.76, '#c97c44')
    g.addColorStop(0.9, '#6a3416'); g.addColorStop(1, '#2a1208')
    ctx.fillStyle = g
    ctx.fill(body)
    ctx.clip(body)
    // hammered metal dimples
    for (let i = 0; i < 700; i++) {
      const x = cx + rand(-1.2, 1.2) * rx, y = cy + rand(0, 1.05) * depth
      const rr = rand(0.012, 0.03) * rx
      ctx.fillStyle = R() < 0.5 ? `rgba(255,210,160,${rand(0.02, 0.05)})` : `rgba(30,10,0,${rand(0.03, 0.08)})`
      ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 0.7, 0, 0, Math.PI * 2); ctx.fill()
    }
    // vertical shading toward the base
    const v = ctx.createLinearGradient(0, cy, 0, cy + depth)
    v.addColorStop(0, 'rgba(0,0,0,0.0)'); v.addColorStop(0.15, 'rgba(0,0,0,0.25)')
    v.addColorStop(0.5, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)')
    ctx.fillStyle = v; ctx.fillRect(cx - rx * 1.3, cy, rx * 2.6, depth * 1.1)
    // a band of engraved lines
    ctx.strokeStyle = 'rgba(60,24,8,0.6)'; ctx.lineWidth = rx * 0.006
    for (const t of [0.3, 0.34]) {
      ctx.beginPath(); ctx.ellipse(cx, cy + depth * t, rx * 1.13, ry * 1.08, 0, 0.05, Math.PI - 0.05); ctx.stroke()
    }
    ctx.restore()
  }

  // inside back wall
  ctx.save()
  ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.97, ry * 0.94, 0, 0, Math.PI * 2)
  const ig = ctx.createLinearGradient(0, cy - ry, 0, cy + ry)
  ig.addColorStop(0, '#3a1c0c'); ig.addColorStop(1, '#120804')
  ctx.fillStyle = ig; ctx.fill()
  ctx.restore()

  const rg = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0)
  rg.addColorStop(0, '#3a1a0a'); rg.addColorStop(0.35, '#a8622e'); rg.addColorStop(0.68, '#ffd29a')
  rg.addColorStop(0.75, '#c8803e'); rg.addColorStop(1, '#3a1a0a')
  ctx.save()
  ctx.strokeStyle = rg; ctx.lineWidth = rim
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, Math.PI * 2); ctx.stroke()
  ctx.strokeStyle = 'rgba(255,225,180,0.35)'; ctx.lineWidth = rim * 0.15
  ctx.beginPath(); ctx.ellipse(cx, cy - rim * 0.3, rx, ry, 0, Math.PI * 1.55, Math.PI * 1.95); ctx.stroke()
  ctx.restore()

  // rice + toppings
  rice(ctx, { cx, cy, rx: rx * 0.94, ry: ry * 0.9, dome: o.dome ?? rx * 0.2, seed: o.seed ?? 7, density: o.density ?? 1, toppings: o.toppings ?? true })

  // rim: front half drawn over the rice edge
  ctx.save()
  ctx.strokeStyle = rg
  ctx.lineWidth = rim
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, -0.02, Math.PI + 0.02); ctx.stroke()
  ctx.strokeStyle = 'rgba(255,230,190,0.55)'; ctx.lineWidth = rim * 0.18
  ctx.beginPath(); ctx.ellipse(cx, cy - rim * 0.3, rx * 0.995, ry * 0.98, 0, 0.1, 1.2); ctx.stroke()
  ctx.restore()
}

function rice(ctx, o) {
  const { cx, cy, rx, ry, dome } = o
  const prev = R
  R = mulberry(o.seed)
  const colN = makeNoise(o.seed + 11, 6)
  const colN2 = makeNoise(o.seed + 23, 14)

  const surf = (u, v) => { // u,v in unit disk -> screen + height
    const r2 = u * u + v * v
    const h = dome * Math.pow(Math.max(0, 1 - r2), 0.75)
    return [cx + u * rx, cy + v * ry - h, h]
  }
  const shade = (u, v) => {
    // normal of the dome, lit from upper right and front
    const k = 1.5 * dome / rx
    const nx = 2 * u * k, ny = 2 * v * k * 0.6
    const L = [0.55, -0.35, 0.76]
    const n = [nx, ny, 1]
    const ln = Math.hypot(...n)
    return clamp((n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / ln, 0, 1)
  }

  // base layer so gaps read as shadow between grains
  ctx.save()
  ctx.beginPath()
  const N = 90
  for (let i = 0; i <= N; i++) { // upper silhouette: highest visible point for each column
    const u = -0.99 + (1.98 * i) / N
    const lim = Math.sqrt(Math.max(0, 0.99 * 0.99 - u * u))
    let best = Infinity
    for (let j = 0; j <= 30; j++) best = Math.min(best, surf(u, -lim + (2 * lim * j) / 30)[1])
    i ? ctx.lineTo(cx + u * rx, best) : ctx.moveTo(cx + u * rx, best)
  }
  for (let i = N; i >= 0; i--) {
    const u = -0.99 + (1.98 * i) / N
    const [x, y] = surf(u, Math.sqrt(Math.max(0, 0.99 * 0.99 - u * u)))
    ctx.lineTo(x, y)
  }
  ctx.closePath()
  const bg = ctx.createLinearGradient(0, cy - ry - dome, 0, cy + ry)
  bg.addColorStop(0, '#a07034'); bg.addColorStop(1, '#5a3814')
  ctx.fillStyle = bg
  ctx.fill()
  ctx.restore()

  const items = []
  const count = Math.round(11000 * o.density)
  const gl = rx * 0.058
  const fs = clamp(ry / rx * 1.3, 0.45, 1)
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt(R()) * 0.985, a = R() * Math.PI * 2
    const u = r * Math.cos(a), v = r * Math.sin(a)
    const [x, y] = surf(u, v)
    // biryani colour: white grains, turmeric yellow, saffron orange, a few dark masala grains
    const n = colN((u + 1) / 2, (v + 1) / 2) * 0.65 + colN2((u + 1) / 2, (v + 1) / 2) * 0.35
    // the noise only sets the odds, so zones blend grain by grain like real dum layers
    const q = clamp(n + (R() - 0.5) * 0.45, 0, 1)
    let c
    if (q > 0.66) c = mix('#e2802a', '#c25a1c', R() * 0.7)
    else if (q > 0.5) c = mix('#f2b640', '#e6952e', R())
    else if (q > 0.38) c = mix('#f7e4b4', '#f2c25e', R())
    else c = mix('#fcf5e6', '#f0e2c4', R())
    if (R() < 0.035) c = mix('#8a4a1c', '#5a2a10', R())
    const sh = 0.42 + 0.78 * Math.pow(shade(u, v), 1.4)
    const edge = 1 - 0.35 * Math.pow(Math.max(0, r - 0.75) / 0.25, 2) * (v < 0 ? 1 : 0.6)
    items.push({ y, draw: () => grain(ctx, x, y, gl * rand(0.85, 1.15), rand(0, Math.PI), c, sh * edge, fs) })
  }

  if (o.toppings) {
    const tops = []
    const place = (k, n, z = 1) => {
      for (let i = 0; i < n; i++) {
        const r = Math.sqrt(R()) * 0.8, a = R() * Math.PI * 2
        tops.push({ k, u: r * Math.cos(a), v: r * Math.sin(a), z })
      }
    }
    place('chicken', 7)
    place('egg', 2)
    place('mint', 34)
    place('saffron', 40)
    place('birista', 150)
    place('anise', 1)
    place('cardamom', 3)
    place('ghee', 70)
    for (const t of tops) {
      const [x, y] = surf(t.u, t.v)
      if (t.k === 'chicken' || t.k === 'egg') {
        // bury the lower edge of meat and egg under a few grains
        const rr = rx * (t.k === 'egg' ? 0.09 : 0.11)
        for (let i = 0; i < 22; i++) {
          const a = rand(0.15, Math.PI - 0.15), d = rand(0.75, 1.05)
          const gx = x + Math.cos(a) * rr * d, gy = y - rr * 0.15 + Math.sin(a) * rr * 0.7 * d
          const c = mix('#f6dca0', '#e2902c', R())
          const k = 0.4 + 0.7 * shade(t.u, t.v)
          const gr = rand(0, Math.PI)
          items.push({ y: y + rr * 0.9, draw: () => grain(ctx, gx, gy, gl * rand(0.85, 1.1), gr, c, k, fs) })
        }
      }
      const sh = 0.6 + 0.5 * shade(t.u, t.v)
      const s = rx
      const pre = { chicken: 0.02, egg: 0.025, mint: 0.03, saffron: 0.03, birista: 0.035, anise: 0.04, cardamom: 0.04, ghee: 0.08 }[t.k]
      items.push({ y: y + s * pre, draw: () => topping(ctx, t.k, x, y, s, sh) })
    }
  }

  items.sort((a, b) => a.y - b.y)
  for (const it of items) it.draw()

  R = prev
}

function grain(ctx, x, y, L, rot, c, k, fs = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(1, fs); ctx.rotate(rot)
  ctx.fillStyle = rgb(c, 1, k * 0.82)
  ctx.beginPath(); ctx.ellipse(0, L * 0.05, L / 2, L * 0.17, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = rgb(c, 1, k)
  ctx.beginPath(); ctx.ellipse(0, 0, L / 2 * 0.96, L * 0.15, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = `rgba(255,250,235,${0.35 * k})`
  ctx.beginPath(); ctx.ellipse(-L * 0.05, -L * 0.05, L * 0.3, L * 0.05, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

function blob(ctx, x, y, r, n, jitter, rot) {
  const pts = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    pts.push([Math.cos(a) * r * rand(1 - jitter, 1 + jitter), Math.sin(a) * r * 0.72 * rand(1 - jitter, 1 + jitter)])
  }
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot)
  ctx.beginPath()
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n]
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2
    i ? ctx.quadraticCurveTo(p[0], p[1], mx, my) : ctx.moveTo(mx, my)
  }
  const p = pts[0], q = pts[1]
  ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
  ctx.closePath()
  ctx.restore()
}

function topping(ctx, k, x, y, s, sh) {
  if (k === 'chicken') {
    const r = s * rand(0.1, 0.14)
    ctx.save()
    ctx.fillStyle = 'rgba(30,10,0,0.45)'
    ctx.filter = `blur(${r * 0.15}px)`
    blob(ctx, x + r * 0.08, y + r * 0.2, r * 1.02, 9, 0.18, rand(0, 3)); ctx.fill()
    ctx.restore()
    const rot = rand(0, 3)
    blob(ctx, x, y - r * 0.15, r, 14, 0.28, rot)
    const g = ctx.createRadialGradient(x + r * 0.35, y - r * 0.6, r * 0.05, x, y, r * 1.15)
    g.addColorStop(0, rgb(hex('#d98a48'), 1, sh)); g.addColorStop(0.3, rgb(hex('#9c3c16'), 1, sh))
    g.addColorStop(0.75, rgb(hex('#5e1e0a'), 1, sh)); g.addColorStop(1, '#2a0c04')
    ctx.fillStyle = g; ctx.fill()
    ctx.save(); ctx.clip()
    // masala coating: clumps, char and oily highlights
    for (let i = 0; i < 140; i++) {
      const px = x + rand(-r, r), py = y - r * 0.15 + rand(-r * 0.75, r * 0.75)
      const t2 = R()
      ctx.fillStyle = t2 < 0.45 ? `rgba(40,10,2,${rand(0.25, 0.6)})` : t2 < 0.8 ? `rgba(196,82,30,${rand(0.25, 0.6)})` : `rgba(255,200,130,${rand(0.2, 0.5)})`
      ctx.beginPath(); ctx.ellipse(px, py, rand(0.02, 0.1) * r, rand(0.02, 0.07) * r, rand(0, 3), 0, Math.PI * 2); ctx.fill()
    }
    ctx.strokeStyle = 'rgba(40,10,2,0.5)'; ctx.lineWidth = r * 0.05
    for (let i = 0; i < 3; i++) { // fibre creases
      ctx.beginPath(); const yy = y - r * 0.15 + rand(-0.4, 0.4) * r
      ctx.moveTo(x - r, yy); ctx.quadraticCurveTo(x, yy + rand(-0.3, 0.3) * r, x + r, yy + rand(-0.2, 0.2) * r); ctx.stroke()
    }
    ctx.strokeStyle = 'rgba(255,236,200,0.55)'; ctx.lineWidth = r * 0.05
    ctx.beginPath(); ctx.arc(x + r * 0.15, y - r * 0.25, r * 0.55, -1.5, -0.7); ctx.stroke()
    ctx.restore()
  } else if (k === 'egg') {
    const r = s * 0.095, rot = rand(-0.5, 0.5)
    ctx.save(); ctx.translate(x, y - r * 0.2); ctx.rotate(rot)
    ctx.fillStyle = 'rgba(40,20,0,0.35)'
    ctx.beginPath(); ctx.ellipse(r * 0.08, r * 0.25, r * 1.05, r * 0.68, 0, 0, Math.PI * 2); ctx.fill()
    const g = ctx.createRadialGradient(r * 0.3, -r * 0.3, 0, 0, 0, r * 1.1)
    g.addColorStop(0, '#fffaf0'); g.addColorStop(0.7, '#f1e4cc'); g.addColorStop(1, '#c9a878')
    ctx.fillStyle = g
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.64, 0, 0, Math.PI * 2); ctx.fill()
    const y2 = ctx.createRadialGradient(r * 0.1, -r * 0.1, 0, 0, 0, r * 0.45)
    y2.addColorStop(0, '#ffd257'); y2.addColorStop(0.7, '#f0a823'); y2.addColorStop(1, '#c97a14')
    ctx.fillStyle = y2
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.45, r * 0.32, 0, 0, Math.PI * 2); ctx.fill()
    ctx.restore()
  } else if (k === 'mint') {
    const L = s * rand(0.045, 0.07), rot = rand(0, Math.PI * 2)
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot)
    ctx.fillStyle = rgb(mix('#2f6a2c', '#5d9a44', R()), 1, sh)
    ctx.beginPath(); ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(L * 0.5, -L * 0.45, L, 0)
    ctx.quadraticCurveTo(L * 0.5, L * 0.45, 0, 0); ctx.fill()
    ctx.strokeStyle = 'rgba(200,235,170,0.5)'; ctx.lineWidth = L * 0.05
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(L * 0.9, 0); ctx.stroke()
    ctx.restore()
  } else if (k === 'saffron') {
    const L = s * rand(0.03, 0.055), a = rand(0, Math.PI * 2)
    ctx.strokeStyle = pick(['#c2200e', '#d8401a', '#a8160a'])
    ctx.lineWidth = s * 0.005; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + Math.cos(a + 0.5) * L * 0.6, y + Math.sin(a + 0.5) * L * 0.3, x + Math.cos(a) * L, y + Math.sin(a) * L * 0.5)
    ctx.stroke()
  } else if (k === 'birista') {
    const r = s * rand(0.012, 0.024), a = rand(0, Math.PI * 2)
    ctx.strokeStyle = rgb(mix('#5a2a0c', '#b8682a', R()), 1, sh)
    ctx.lineWidth = s * rand(0.005, 0.008); ctx.lineCap = 'round'
    ctx.beginPath(); ctx.arc(x, y, r, a, a + rand(1.5, 3.5)); ctx.stroke()
  } else if (k === 'anise') {
    starAnise(ctx, x, y, s * 0.06, rand(0, 3))
  } else if (k === 'cardamom') {
    cardamom(ctx, x, y, s * 0.03, rand(0, 3))
  } else if (k === 'ghee') {
    ctx.fillStyle = `rgba(255,248,225,${rand(0.4, 0.85) * sh})`
    ctx.beginPath(); ctx.arc(x, y, s * rand(0.002, 0.005), 0, Math.PI * 2); ctx.fill()
  }
}

// ---------- small bowls (raita, salan, powders) ----------
function bowl(ctx, cx, cy, rx, tilt, fill) {
  const ry = rx * tilt, depth = rx * 0.38
  ctx.save()
  ctx.filter = `blur(${rx * 0.08}px)`
  ctx.fillStyle = 'rgba(0,0,0,0.6)'
  ctx.beginPath(); ctx.ellipse(cx + rx * 0.05, cy + depth * 0.8, rx * 0.95, ry * 0.8, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  const body = new Path2D()
  body.moveTo(cx - rx, cy)
  body.bezierCurveTo(cx - rx, cy + depth * 0.9, cx - rx * 0.5, cy + depth, cx, cy + depth)
  body.bezierCurveTo(cx + rx * 0.5, cy + depth, cx + rx, cy + depth * 0.9, cx + rx, cy)
  body.ellipse(cx, cy, rx, ry, 0, 0, Math.PI, false)
  const g = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0)
  g.addColorStop(0, '#2a1208'); g.addColorStop(0.5, '#8f4a22'); g.addColorStop(0.7, '#f0b67a'); g.addColorStop(0.8, '#a85e2a'); g.addColorStop(1, '#2a1208')
  ctx.fillStyle = g; ctx.fill(body)
  ctx.fillStyle = '#2a1408'
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill()
  // contents
  ctx.save()
  ctx.beginPath(); ctx.ellipse(cx, cy + ry * 0.06, rx * 0.93, ry * 0.86, 0, 0, Math.PI * 2); ctx.clip()
  const cg = ctx.createRadialGradient(cx + rx * 0.3, cy - ry * 0.4, 0, cx, cy, rx)
  cg.addColorStop(0, fill.lite); cg.addColorStop(1, fill.base)
  ctx.fillStyle = cg; ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2)
  for (let i = 0; i < (fill.specks?.n ?? 0); i++) {
    ctx.fillStyle = pick(fill.specks.colors)
    ctx.beginPath()
    ctx.ellipse(cx + rand(-rx, rx) * 0.85, cy + rand(-ry, ry) * 0.8, rx * rand(0.02, 0.05), ry * rand(0.02, 0.05), rand(0, 3), 0, Math.PI * 2)
    ctx.fill()
  }
  if (fill.oil) {
    for (let i = 0; i < 18; i++) {
      ctx.strokeStyle = `rgba(255,170,80,${rand(0.15, 0.4)})`; ctx.lineWidth = rx * 0.012
      ctx.beginPath(); ctx.ellipse(cx + rand(-rx, rx) * 0.7, cy + rand(-ry, ry) * 0.6, rx * rand(0.03, 0.08), ry * rand(0.03, 0.08), 0, 0, Math.PI * 2); ctx.stroke()
    }
  }
  ctx.restore()
  ctx.strokeStyle = g; ctx.lineWidth = rx * 0.06
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke()
  ctx.strokeStyle = 'rgba(255,225,180,0.5)'; ctx.lineWidth = rx * 0.012
  ctx.beginPath(); ctx.ellipse(cx, cy - rx * 0.02, rx, ry, 0, 0.2, 1.1); ctx.stroke()
}

function powderMound(ctx, cx, cy, rx, ry, c1, c2) {
  ctx.save()
  const g = ctx.createRadialGradient(cx + rx * 0.2, cy - ry * 0.6, 0, cx, cy, rx)
  g.addColorStop(0, c1); g.addColorStop(1, c2)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(cx - rx, cy)
  ctx.bezierCurveTo(cx - rx * 0.6, cy - ry * 1.6, cx + rx * 0.6, cy - ry * 1.6, cx + rx, cy)
  ctx.ellipse(cx, cy, rx, ry * 0.5, 0, 0, Math.PI)
  ctx.fill()
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)'
    ctx.fillRect(cx + rand(-rx, rx) * 0.9, cy + rand(-ry * 1.1, ry * 0.4), 1.5, 1.5)
  }
  ctx.restore()
}

// ---------- steam ----------
function steam(ctx, W, H, sources, s, strength = 1) {
  const [sc, st] = layer(W, H)
  st.lineCap = 'round'
  for (const src of sources) {
    for (let w = 0; w < (src.n ?? 5); w++) {
      const x0 = src.x + rand(-1, 1) * src.spread
      const y0 = src.y
      const height = s * rand(0.5, 1.2) * (src.h ?? 1)
      const phase = rand(0, Math.PI * 2), freq = rand(1.6, 3.2), amp = s * rand(0.05, 0.11)
      const drift = s * rand(-0.1, 0.3)
      const width = s * rand(0.018, 0.05)
      for (let k = 0; k < 3; k++) {
        st.strokeStyle = `rgba(255,240,225,${rand(0.16, 0.3) * strength / (k + 1)})`
        st.lineWidth = width * (1 + k * 0.9)
        st.beginPath()
        for (let i = 0; i <= 40; i++) {
          const t = i / 40
          const x = x0 + Math.sin(phase + t * freq * Math.PI) * amp * Math.sqrt(t) + drift * t * t
          const y = y0 - t * height + rand(0, 0.5) * 0
          i ? st.lineTo(x, y) : st.moveTo(x, y)
        }
        st.stroke()
      }
    }
  }
  // fade towards the top of each wisp
  st.globalCompositeOperation = 'destination-in'
  const fg = st.createLinearGradient(0, 0, 0, H)
  const topY = Math.min(...sources.map(s2 => s2.y)) - s * 1.5
  fg.addColorStop(0, 'rgba(0,0,0,0)')
  fg.addColorStop(clamp(topY / H, 0, 1), 'rgba(0,0,0,0)')
  fg.addColorStop(clamp((Math.min(...sources.map(s2 => s2.y)) - s * 0.2) / H, 0, 1), 'rgba(0,0,0,1)')
  fg.addColorStop(1, 'rgba(0,0,0,1)')
  st.fillStyle = fg; st.fillRect(0, 0, W, H)
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  ctx.filter = `blur(${Math.round(s * 0.035)}px)`
  ctx.drawImage(sc, 0, 0)
  ctx.globalAlpha = 0.3
  ctx.filter = `blur(${Math.round(s * 0.016)}px)`
  ctx.drawImage(sc, 0, 0)
  ctx.restore()
}

// ---------- finishing ----------
function grade(ctx, W, H, o = {}) {
  // warm soft-light wash
  ctx.save()
  ctx.globalCompositeOperation = 'soft-light'
  ctx.fillStyle = 'rgba(255,150,60,0.22)'
  ctx.fillRect(0, 0, W, H)
  ctx.restore()
  // calm, darker negative space on one side
  if (o.darkSide) {
    const left = o.darkSide === 'left'
    const g = ctx.createLinearGradient(left ? 0 : W, 0, left ? W * (o.darkReach ?? 0.6) : W * (1 - (o.darkReach ?? 0.6)), 0)
    g.addColorStop(0, `rgba(14,10,8,${o.darkAlpha ?? 0.8})`)
    g.addColorStop(1, 'rgba(14,10,8,0)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  }
  if (o.darkTop) {
    const g = ctx.createLinearGradient(0, 0, 0, H * o.darkTop)
    g.addColorStop(0, 'rgba(14,10,8,0.85)'); g.addColorStop(1, 'rgba(14,10,8,0)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  }
  // vignette
  const v = ctx.createRadialGradient(W * (o.vx ?? 0.62), H * (o.vy ?? 0.55), Math.min(W, H) * 0.25, W * 0.5, H * 0.5, Math.max(W, H) * 0.8)
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)')
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H)
  // film grain
  const img = ctx.getImageData(0, 0, W, H)
  const d = img.data
  const gr = mulberry(99)
  for (let i = 0; i < d.length; i += 4) {
    const n = (gr() - 0.5) * 14
    d[i] += n; d[i + 1] += n; d[i + 2] += n
  }
  ctx.putImageData(img, 0, 0)
}

// ---------- banana-leaf parcel (takeaway packaging) ----------
function parcel(ctx, cx, cy, w, h, rot) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot)
  ctx.save(); ctx.filter = `blur(${w * 0.04}px)`; ctx.fillStyle = 'rgba(0,0,0,0.7)'
  ctx.beginPath(); ctx.roundRect(-w / 2 + w * 0.04, -h / 2 + h * 0.1, w, h, w * 0.12); ctx.fill(); ctx.restore()
  const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
  g.addColorStop(0, '#4f7d45'); g.addColorStop(0.45, '#2f5a35'); g.addColorStop(1, '#16301b')
  ctx.fillStyle = g
  ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, w * 0.12); ctx.fill()
  ctx.save(); ctx.clip()
  for (let x = -w / 2; x < w / 2; x += w * 0.012) {
    ctx.strokeStyle = R() < 0.5 ? `rgba(10,30,14,${rand(0.15, 0.3)})` : `rgba(160,200,120,${rand(0.05, 0.12)})`
    ctx.lineWidth = rand(0.6, 1.6) * w / 600
    ctx.beginPath(); ctx.moveTo(x, -h / 2); ctx.lineTo(x + w * 0.05, h / 2); ctx.stroke()
  }
  // folded flap
  ctx.fillStyle = 'rgba(10,25,12,0.35)'
  ctx.beginPath(); ctx.moveTo(-w / 2, -h * 0.05); ctx.lineTo(0, h * 0.18); ctx.lineTo(w / 2, -h * 0.05); ctx.lineTo(w / 2, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.fill()
  ctx.strokeStyle = 'rgba(200,230,160,0.35)'; ctx.lineWidth = w * 0.006
  ctx.beginPath(); ctx.moveTo(-w / 2, -h * 0.05); ctx.lineTo(0, h * 0.18); ctx.lineTo(w / 2, -h * 0.05); ctx.stroke()
  const sh = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2)
  sh.addColorStop(0.2, 'rgba(255,220,150,0)'); sh.addColorStop(0.45, 'rgba(255,214,140,0.18)'); sh.addColorStop(0.6, 'rgba(255,214,140,0)')
  ctx.fillStyle = sh; ctx.fillRect(-w / 2, -h / 2, w, h)
  ctx.restore()
  // jute twine
  const twine = (path) => {
    ctx.strokeStyle = '#6b5130'; ctx.lineWidth = w * 0.026; path(); ctx.stroke()
    ctx.strokeStyle = '#c9a66b'; ctx.lineWidth = w * 0.018; path(); ctx.stroke()
    ctx.setLineDash([w * 0.012, w * 0.01]); ctx.strokeStyle = 'rgba(90,60,30,0.7)'; ctx.lineWidth = w * 0.006; path(); ctx.stroke(); ctx.setLineDash([])
  }
  twine(() => { ctx.beginPath(); ctx.moveTo(-w / 2, h * 0.02); ctx.bezierCurveTo(-w * 0.2, h * 0.06, w * 0.2, -h * 0.02, w / 2, h * 0.03) })
  twine(() => { ctx.beginPath(); ctx.moveTo(w * 0.02, -h / 2); ctx.bezierCurveTo(w * 0.05, -h * 0.2, -w * 0.02, h * 0.2, w * 0.03, h / 2) })
  // knot and loose ends
  ctx.fillStyle = '#b8935a'
  ctx.beginPath(); ctx.ellipse(w * 0.025, h * 0.025, w * 0.035, w * 0.028, 0.4, 0, Math.PI * 2); ctx.fill()
  twine(() => { ctx.beginPath(); ctx.moveTo(w * 0.03, h * 0.03); ctx.quadraticCurveTo(w * 0.12, h * 0.2, w * 0.2, h * 0.16) })
  twine(() => { ctx.beginPath(); ctx.moveTo(w * 0.02, h * 0.03); ctx.quadraticCurveTo(-w * 0.08, h * 0.25, -w * 0.02, h * 0.3) })
  ctx.restore()
}

function kraft(ctx, x, y, w, h, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot)
  ctx.save(); ctx.filter = `blur(${w * 0.02}px)`; ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(-w / 2 + 8, -h / 2 + 14, w, h); ctx.restore()
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0)
  g.addColorStop(0, '#7a5530'); g.addColorStop(0.6, '#b0844e'); g.addColorStop(1, '#8a6238')
  ctx.fillStyle = g; ctx.fillRect(-w / 2, -h / 2, w, h)
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = R() < 0.5 ? `rgba(60,35,10,${rand(0.05, 0.2)})` : `rgba(240,200,140,${rand(0.04, 0.12)})`
    ctx.fillRect(rand(-w / 2, w / 2), rand(-h / 2, h / 2), rand(1, 6), 1)
  }
  ctx.restore()
}

// ---------- presets ----------
const PRESETS = {
  // 16:9 landing + sign-up hero: dish right, calm dark space left
  cover: { W: 2400, H: 1350, draw(ctx, W, H) {
    backdrop(ctx, W, H, { horizon: H * 0.4, bokehFrom: 0.5 })
    const s = W * 0.25
    const cx = W * 0.7, cy = H * 0.6
    bananaLeaf(ctx, W * 0.74, H * 0.78, W * 0.78, H * 0.85, -0.12, 0.42)
    scatterSpices(ctx, [
      { k: 'cinnamon', x: W * 0.47, y: H * 0.93, r: -0.25, z: 1.1 },
      { k: 'anise', x: W * 0.53, y: H * 0.84 }, { k: 'cardamom', x: W * 0.5, y: H * 0.8 },
      { k: 'cardamom', x: W * 0.455, y: H * 0.86 }, { k: 'clove', x: W * 0.52, y: H * 0.95 },
      { k: 'pepper', x: W * 0.49, y: H * 0.88 }, { k: 'pepper', x: W * 0.505, y: H * 0.9 },
      { k: 'pepper', x: W * 0.44, y: H * 0.95 },
      { k: 'chilli', x: W * 0.9, y: H * 0.9, r: 2.6, z: 1.3 },
      { k: 'bay', x: W * 0.93, y: H * 0.52, r: 2.2 },
      { k: 'anise', x: W * 0.96, y: H * 0.7, z: 1.2 },
    ], s)
    handi(ctx, { cx, cy, rx: s, tilt: 0.4, depth: s * 0.6, dome: s * 0.36, seed: 7 })
    scatterSpices(ctx, [
      { k: 'chilli', x: W * 0.56, y: H * 1.0, r: -0.6, z: 1.8 },
      { k: 'anise', x: W * 0.8, y: H * 1.02, z: 1.8 },
    ], s, 6)
    steam(ctx, W, H, [{ x: cx - s * 0.1, y: cy - s * 0.2, spread: s * 0.6, n: 12 }], s, 1)
    grade(ctx, W, H, { darkSide: 'left', darkReach: 0.62, darkAlpha: 0.78, vx: 0.7, vy: 0.55 })
  } },

  // 3:4 phone crop: dish low and to the right, headroom on top for the title
  coverMobile: { W: 1200, H: 1600, draw(ctx, W, H) {
    backdrop(ctx, W, H, { horizon: H * 0.56, bokehFrom: 0.1, bokeh: 22, lightX: 0.75, lightY: 0.45 })
    const s = W * 0.5
    const cx = W * 0.6, cy = H * 0.77
    bananaLeaf(ctx, W * 0.6, H * 0.88, W * 1.7, H * 0.5, -0.1, 0.45)
    scatterSpices(ctx, [
      { k: 'cinnamon', x: W * 0.12, y: H * 0.95, r: 0.4 },
      { k: 'anise', x: W * 0.1, y: H * 0.84 }, { k: 'cardamom', x: W * 0.2, y: H * 0.88 },
      { k: 'chilli', x: W * 0.06, y: H * 0.75, r: 0.3 },
      { k: 'pepper', x: W * 0.17, y: H * 0.8 },
    ], s)
    handi(ctx, { cx, cy, rx: s, tilt: 0.36, depth: s * 0.5, dome: s * 0.24, seed: 7 })
    steam(ctx, W, H, [{ x: cx - s * 0.1, y: cy - s * 0.2, spread: s * 0.5, n: 6, h: 1.1 }], s, 1)
    grade(ctx, W, H, { darkTop: 0.6, vx: 0.6, vy: 0.75 })
  } },

  // offer card: family feast, seen from above with raita and salan
  offerFeast: { W: 1200, H: 800, draw(ctx, W, H) {
    R = mulberry(31)
    backdrop(ctx, W, H, { horizon: -1, bokeh: 0 })
    bananaLeaf(ctx, W * 0.5, H * 0.55, W * 1.3, H * 1.3, 0.25, 0.8)
    const s = W * 0.27
    bowl(ctx, W * 0.16, H * 0.3, W * 0.1, 0.8, { base: '#e8e0cc', lite: '#fffaf0', specks: { n: 40, colors: ['#5d8a44', '#3f6a2c', '#c7d6a0'] } })
    bowl(ctx, W * 0.86, H * 0.74, W * 0.11, 0.8, { base: '#7a2c10', lite: '#c0602a', oil: true, specks: { n: 30, colors: ['#3a1206', '#e09040'] } })
    handi(ctx, { cx: W * 0.52, cy: H * 0.5, rx: s, tilt: 0.8, depth: s * 0.12, dome: s * 0.08, seed: 12 })
    scatterSpices(ctx, [
      { k: 'chilli', x: W * 0.12, y: H * 0.8, r: 0.5 }, { k: 'anise', x: W * 0.88, y: H * 0.22 },
      { k: 'cardamom', x: W * 0.82, y: H * 0.32 }, { k: 'clove', x: W * 0.2, y: H * 0.62 },
    ], s)
    grade(ctx, W, H, { vx: 0.5, vy: 0.5 })
  } },

  // offer card: whole spice still life with turmeric and chilli powder
  offerSpices: { W: 1200, H: 800, draw(ctx, W, H) {
    R = mulberry(44)
    backdrop(ctx, W, H, { horizon: H * 0.18, bokeh: 10, bokehFrom: 0.2 })
    const s = W * 0.35
    bananaLeaf(ctx, W * 0.6, H * 0.7, W * 1.1, H * 0.7, 0.12, 0.6)
    bowl(ctx, W * 0.33, H * 0.55, W * 0.15, 0.45, { base: '#c47a14', lite: '#f2b632' })
    powderMound(ctx, W * 0.33, H * 0.55, W * 0.11, W * 0.04, '#ffd04a', '#c8800e')
    bowl(ctx, W * 0.68, H * 0.62, W * 0.13, 0.45, { base: '#7a1408', lite: '#c0301a' })
    powderMound(ctx, W * 0.68, H * 0.62, W * 0.095, W * 0.035, '#e04a24', '#7a1408')
    scatterSpices(ctx, [
      { k: 'cinnamon', x: W * 0.52, y: H * 0.86, r: 0.1, z: 1.4 },
      { k: 'anise', x: W * 0.15, y: H * 0.8, z: 1.4 }, { k: 'anise', x: W * 0.88, y: H * 0.4, z: 1.2 },
      { k: 'cardamom', x: W * 0.2, y: H * 0.9, z: 1.4 }, { k: 'cardamom', x: W * 0.85, y: H * 0.86, z: 1.4 },
      { k: 'chilli', x: W * 0.88, y: H * 0.78, r: 2.8, z: 1.3 }, { k: 'clove', x: W * 0.45, y: H * 0.42, z: 1.4 },
      { k: 'pepper', x: W * 0.5, y: H * 0.7, z: 1.4 }, { k: 'pepper', x: W * 0.52, y: H * 0.68, z: 1.4 },
      { k: 'bay', x: W * 0.05, y: H * 0.6, r: -0.3, z: 1.4 },
    ], s)
    grade(ctx, W, H, { vx: 0.5, vy: 0.6 })
  } },

  // offer card: takeaway parcel wrapped in banana leaf and kraft paper
  offerParcel: { W: 1200, H: 800, draw(ctx, W, H) {
    R = mulberry(57)
    backdrop(ctx, W, H, { horizon: H * 0.3, bokeh: 14, bokehFrom: 0.1 })
    kraft(ctx, W * 0.52, H * 0.66, W * 0.82, H * 0.72, -0.06)
    parcel(ctx, W * 0.5, H * 0.6, W * 0.46, H * 0.44, -0.08)
    scatterSpices(ctx, [
      { k: 'chilli', x: W * 0.12, y: H * 0.85, r: 0.4, z: 1.3 }, { k: 'anise', x: W * 0.86, y: H * 0.86, z: 1.3 },
      { k: 'cardamom', x: W * 0.8, y: H * 0.92, z: 1.3 }, { k: 'clove', x: W * 0.18, y: H * 0.95, z: 1.3 },
    ], W * 0.35)
    steam(ctx, W, H, [{ x: W * 0.5, y: H * 0.4, spread: W * 0.12, n: 4, h: 0.8 }], W * 0.3, 0.9)
    grade(ctx, W, H, { vx: 0.5, vy: 0.6 })
  } },

  // reward banner: 3:1, dish right, text space left
  reward: { W: 2400, H: 800, draw(ctx, W, H) {
    R = mulberry(71)
    backdrop(ctx, W, H, { horizon: H * 0.35, bokehFrom: 0.55, bokeh: 18 })
    const s = W * 0.17
    bananaLeaf(ctx, W * 0.8, H * 0.85, W * 0.6, H * 0.9, -0.08, 0.5)
    handi(ctx, { cx: W * 0.78, cy: H * 0.62, rx: s, tilt: 0.38, depth: s * 0.5, dome: s * 0.24, seed: 19 })
    scatterSpices(ctx, [{ k: 'anise', x: W * 0.58, y: H * 0.88 }, { k: 'cardamom', x: W * 0.6, y: H * 0.78 }, { k: 'chilli', x: W * 0.97, y: H * 0.5, r: 2.4 }], s)
    steam(ctx, W, H, [{ x: W * 0.77, y: H * 0.55, spread: s * 0.5, n: 5, h: 0.7 }], s, 0.9)
    grade(ctx, W, H, { darkSide: 'left', darkReach: 0.7, darkAlpha: 0.85, vx: 0.75, vy: 0.6 })
  } },

  // owner dashboard: compact 5:1 strip
  owner: { W: 2400, H: 480, draw(ctx, W, H) {
    R = mulberry(83)
    backdrop(ctx, W, H, { horizon: H * 0.3, bokehFrom: 0.6, bokeh: 12 })
    const s = W * 0.13
    bananaLeaf(ctx, W * 0.84, H * 0.9, W * 0.5, H * 1.2, -0.05, 0.5)
    handi(ctx, { cx: W * 0.83, cy: H * 0.66, rx: s, tilt: 0.4, depth: s * 0.5, dome: s * 0.22, seed: 23 })
    scatterSpices(ctx, [
      { k: 'cinnamon', x: W * 0.6, y: H * 0.85, r: 0.1 }, { k: 'anise', x: W * 0.66, y: H * 0.62 },
      { k: 'chilli', x: W * 0.98, y: H * 0.4, r: 2.4 }, { k: 'cardamom', x: W * 0.69, y: H * 0.88 },
    ], s)
    steam(ctx, W, H, [{ x: W * 0.82, y: H * 0.55, spread: s * 0.4, n: 4, h: 0.5 }], s, 0.8)
    grade(ctx, W, H, { darkSide: 'left', darkReach: 0.75, darkAlpha: 0.9, vx: 0.8, vy: 0.6 })
  } },
}

window.renderPreset = (name) => {
  const p = PRESETS[name]
  R = mulberry(1 + name.length * 13)
  const c = document.getElementById('c')
  c.width = p.W; c.height = p.H
  const ctx = c.getContext('2d')
  p.draw(ctx, p.W, p.H)
  return c.toDataURL('image/png')
}
window.PRESET_NAMES = Object.keys(PRESETS)
void PAL
