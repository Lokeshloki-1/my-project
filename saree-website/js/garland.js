// A flower arch painted petal by petal: marigolds, jasmine and mango leaves.
const rnd = (() => { let s = 7; return () => (s = s * 16807 % 2147483647) / 2147483647 })()

// one marigold head: rings of ruffled petals, darker underneath, lit from the top left
function marigold(size, hue, light) {
  const c = document.createElement('canvas'); c.width = c.height = size
  const g = c.getContext('2d'), R = size * .46
  g.translate(size / 2, size / 2)
  g.fillStyle = `hsl(${hue - 12} 95% ${light - 26}%)`; g.beginPath(); g.arc(0, 0, R * .8, 0, 7); g.fill()
  for (let ring = 0; ring < 7; ring++) {
    const rr = R * (1 - ring * .135), n = 22 - ring * 2
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + ring * .5 + rnd() * .3, len = rr * (.56 + rnd() * .12), wide = rr * (.2 + rnd() * .06)
      g.save(); g.rotate(a); g.translate(rr - len, 0)
      const l = light - 10 + ring * 3 + rnd() * 8 - Math.sin(a) * 6 - Math.cos(a) * 4
      const fill = g.createLinearGradient(0, 0, len, 0)
      fill.addColorStop(0, `hsl(${hue - 10} 96% ${l - 22}%)`); fill.addColorStop(.6, `hsl(${hue} 100% ${l}%)`); fill.addColorStop(1, `hsl(${hue + 7} 100% ${l + 14}%)`)
      g.fillStyle = fill; g.shadowColor = '#4a1500aa'; g.shadowBlur = size * .025
      g.beginPath(); g.moveTo(0, -wide * .25)
      g.quadraticCurveTo(len * .6, -wide * 1.1, len * .92, -wide * .7)
      // the frilled tip
      for (let k = 0; k < 4; k++) { const y = -wide * .7 + wide * 1.4 * (k + 1) / 4; g.quadraticCurveTo(len * (1.04 + rnd() * .08), y - wide * .18, len * (.9 + rnd() * .05), y) }
      g.quadraticCurveTo(len * .6, wide * 1.1, 0, wide * .25); g.fill(); g.restore()
    }
  }
  return c
}

function leaf(g, x, y, a, len) {
  g.save(); g.translate(x, y); g.rotate(a)
  const f = g.createLinearGradient(0, -len * .2, 0, len * .2); f.addColorStop(0, '#4f8a2c'); f.addColorStop(.5, '#2f6a1f'); f.addColorStop(1, '#173f12')
  g.fillStyle = f; g.shadowColor = '#0008'; g.shadowBlur = 6
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * .45, -len * .26, len, 0); g.quadraticCurveTo(len * .45, len * .26, 0, 0); g.fill()
  g.shadowBlur = 0; g.strokeStyle = '#a6c66a99'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * .5, len * .02, len * .94, 0); g.stroke()
  g.restore()
}

// a jasmine bud
function bud(g, x, y, a, r) {
  g.save(); g.translate(x, y); g.rotate(a)
  const f = g.createLinearGradient(0, -r, 0, r); f.addColorStop(0, '#fffef6'); f.addColorStop(.6, '#f4eed6'); f.addColorStop(1, '#b9c48a')
  g.fillStyle = f; g.shadowColor = '#0007'; g.shadowBlur = 4
  g.beginPath(); g.ellipse(0, 0, r * .5, r, 0, 0, 7); g.fill(); g.restore()
}

// the arch is laid out on a 400 x 520 frame, with room around it for the flower heads
export function paintGarland(canvas) {
  const M = 44, D = 2, g = canvas.getContext('2d')
  canvas.width = (400 + M * 2) * D; canvas.height = (520 + M * 2) * D
  g.scale(D, D); g.translate(M, M)
  const path = []
  for (let y = 520; y > 196; y -= 19) path.push([20, y, -1.571])
  for (let i = 0; i <= 29; i++) { const a = Math.PI * (1 - i / 29); path.push([200 + Math.cos(a) * 180, 196 - Math.sin(a) * 180, Math.atan2(-Math.cos(a), Math.sin(a)) + 0]) }
  for (let y = 215; y <= 520; y += 19) path.push([380, y, 1.571])
  path.forEach(([x, y], i) => { if (i % 2) return; for (const side of [-1, 1]) leaf(g, x, y, Math.atan2(y - 260, x - 200) + side * .8 + (side < 0 ? Math.PI * .25 : 0), 36 + rnd() * 16) })
  const heads = [marigold(128, 28, 54), marigold(128, 34, 56), marigold(128, 45, 56), marigold(128, 18, 50)]
  const put = (x, y, i, r) => { g.save(); g.translate(x, y); g.rotate(rnd() * 6.28); g.shadowColor = '#000a'; g.shadowBlur = 10; g.shadowOffsetY = 3; g.drawImage(heads[i], -r, -r, r * 2, r * 2); g.restore() }
  path.forEach(([x, y], i) => put(x + rnd() * 4 - 2, y + rnd() * 4 - 2, [0, 1, 0, 2, 3][i % 5], 19 + rnd() * 3))
  // jasmine strings hang inside the arch
  for (const [x, y, n] of [[47, 172, 13], [72, 108, 8], [328, 108, 8], [353, 172, 13]]) {
    for (let k = 0; k < n; k++) for (const side of [-1, 1]) bud(g, x + side * 2.6, y + k * 9 + (side > 0 ? 4 : 0), side * .5, 5.2)
    put(x, y + n * 9 + 8, 3, 9)
  }
}
