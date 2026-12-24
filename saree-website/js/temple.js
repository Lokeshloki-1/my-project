// The way in: a temple raised stone by stone as you scroll, its doors, its corridor, then the shop.
// The stones are pieces of one photograph (img/temple/), so the carving is exactly as pictured.

const skip = location.hash || matchMedia('(prefers-reduced-motion: reduce)').matches || !document.createElement('canvas').getContext('webgl2')
if (!skip) start()

function start() {
  const root = document.documentElement
  root.classList.add('intro')
  history.scrollRestoration = 'manual'; scrollTo(0, 0)
  // the scroll this story takes; the shop begins right after it
  const space = document.createElement('div'); space.id = 'templeSpace'
  document.querySelector('#stage').before(space)
  const ui = document.createElement('div'); ui.id = 'temple'
  ui.innerHTML = `<div class="storm"><i></i><i></i></div><div class="gold-sky"></div><div class="sun"></div><div class="rainbow"></div><canvas class="scene"></canvas><canvas class="rain"></canvas><div class="shine"></div><span class="down" aria-hidden="true"></span><button class="past">Skip to the shop ›</button>`
  document.body.append(ui)
  ui.querySelector('.past').onclick = () => scrollTo({ top: space.offsetHeight, behavior: 'instant' })
  const end = () => space.offsetHeight
  // until the stones arrive, at least the sky responds
  run(ui, end).catch(e => { console.error(e); ui.remove(); space.remove(); root.classList.remove('intro') })
}

async function run(ui, end) {
  const THREE = await import('../vendor/three.module.min.js')
  const loader = new THREE.TextureLoader()
  const load = async n => { const t = await loader.loadAsync(`img/temple/${n}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }
  const [front, inner, walk, guardL, guardR, bushL, bushR] = await Promise.all(['front', 'inner', 'walk', 'guard-l', 'guard-r', 'bush-l', 'bush-r'].map(load))

  const canvas = ui.querySelector('.scene')
  const gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, .1, 80)
  const X = px => (px - 545) / 100, Y = py => (915 - py) / 100
  const tinted = []   // materials that brighten as the storm clears: [material, strength]
  const mat = (map, k = 1, o = {}) => { const m = new THREE.MeshBasicMaterial({ map, alphaTest: .4, side: THREE.DoubleSide, ...o }); tinted.push([m, k, m.color.clone()]); return m }
  const mesh = (geo, m, x, y, z, into = scene) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); into.add(o); return o }

  // a rectangle of the photograph, W x H pixels of its texture
  function cut(x0, y0, x1, y1, W = 1091, H = 915) {
    const g = new THREE.PlaneGeometry((x1 - x0) / 100, (y1 - y0) / 100), uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * (x1 - x0)) / W, 1 - (y1 - uv.getY(i) * (y1 - y0)) / H)
    return g
  }

  /* ---------- the stones ---------- */
  const face = mat(front), back = [.55, .42, .32, .24].map(k => mat(front, k))
  const mirror = mat(front, .7)
  const blocks = []
  function block(geo, faceMat, sides, x, y, z, t0, dur, from, turn) {
    const g = new THREE.Group(); mesh(geo, faceMat, 0, 0, 0, g)
    sides.forEach((m, i) => mesh(geo, m, 0, 0, -.08 * (i + 1), g))
    scene.add(g)
    const image = mesh(geo, faceMat === face ? mirror : faceMat, x, -y, z); image.scale.y = -1
    blocks.push({ g, image, x, y, z, t0, dur, from, turn })
  }
  // one course of stones: from py y0 to y1, cut at the given px, laid between t0 and t1
  function course(y0, y1, xs, t0, t1, fall = 2.2) {
    const n = xs.length - 1, order = [...Array(n).keys()].sort((a, b) => Math.abs(a - (n - 1) / 2) - Math.abs(b - (n - 1) / 2)).reverse()
    order.forEach((i, k) => {
      const x0 = xs[i], x1 = xs[i + 1], side = (x0 + x1) / 2 < 545 ? -1 : 1
      const at = t0 < 0 ? -1 : t0 + (t1 - t0) * .55 * k / Math.max(1, n - 1)
      block(cut(x0, y0, x1, y1), face, back, X((x0 + x1) / 2), Y((y0 + y1) / 2), 0, at, (t1 - t0) * .45, [side * (.5 + k % 3 * .5), fall + k % 2 * .8, 2.5 + k % 3], side * (.18 + k % 2 * .12))
    })
  }
  const wall = [0, 100, 174, 300, 366, 430, 540, 641, 705, 772, 897, 985, 1091]
  course(855, 915, [0, 110, 230, 340, 430, 641, 750, 860, 975, 1091], -1, -1)     // adhisthanam: already there
  course(785, 855, [0, 90, 200, 320, 430, 641, 770, 880, 1000, 1091], .03, .11)
  course(695, 785, wall, .10, .17); course(605, 695, wall, .15, .22); course(505, 605, wall, .20, .27)
  course(455, 505, [0, 120, 250, 350, 545, 740, 840, 960, 1091], .27, .34, 3)    // gateway beam
  course(330, 455, [0, 110, 175, 300, 390, 490, 590, 690, 790, 915, 970, 1091], .40, .47, 3)
  course(235, 330, [150, 260, 380, 470, 620, 710, 830, 940], .46, .51, 3)
  course(150, 235, [180, 300, 430, 545, 660, 790, 900], .49, .54, 3)
  course(75, 150, [230, 330, 450, 545, 640, 760, 860], .52, .57, 3)
  course(0, 75, [240, 330, 413, 490, 562, 643, 720, 850], .56, .63, 3.5)         // kalasam
  // the two guardians step into their niches
  ;[[guardL, 237, -1, .345], [guardR, 834, 1, .365]].forEach(([tex, px, side, at]) => {
    const m = mat(tex, 1.05)
    block(new THREE.PlaneGeometry(1.26, 2.38), m, [mat(tex, .4)], X(px), Y(631), .12, at, .05, [side * 2.6, .4, 3.5], side * .5)
  })
  // the compound wall runs on to both sides, rising with the temple's own walls
  const compound = []
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
    const w = mesh(cut(0, 600, 160, 915), mat(front, .5), side * (5.45 + .8 + i * 1.6), 1.575, -.45)
    w.scale.x = (i % 2 ? 1 : -1) * side; compound.push([w, .11 + i * .03])
  }

  // dust where each stone lands
  const dot = document.createElement('canvas'); dot.width = dot.height = 64
  const dg = dot.getContext('2d'), puffGrad = dg.createRadialGradient(32, 32, 2, 32, 32, 32); puffGrad.addColorStop(0, '#e8cfa8cc'); puffGrad.addColorStop(1, '#e8cfa800'); dg.fillStyle = puffGrad; dg.fillRect(0, 0, 64, 64)
  const dustTex = new THREE.CanvasTexture(dot); dustTex.colorSpace = THREE.SRGBColorSpace
  blocks.filter(b => b.t0 >= 0).forEach((b, i) => { if (i % 2) return; b.dust = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, transparent: true, depthWrite: false, opacity: 0 })); b.dust.position.set(b.x, b.y - .3, .4); scene.add(b.dust) })

  /* ---------- the ground: wet stone, a fence either side, the bushes ---------- */
  const CX = -.1
  const floor = (w, len, x, z, k, repeat, opacity) => {
    const t = walk.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.needsUpdate = true
    const m = mat(t, k, { alphaTest: 0, transparent: true, opacity, depthWrite: false })
    const o = mesh(new THREE.PlaneGeometry(w, len), m, x, 0, z); o.rotation.x = -Math.PI / 2; return o
  }
  floor(3.2, 22, CX, 11, 1, [1, 1.7], .74)
  floor(14, 22, CX - 8.6, 11, .5, [4.4, 1.7], .82); floor(14, 22, CX + 8.6, 11, .5, [4.4, 1.7], .82)
  const metal = new THREE.MeshBasicMaterial({ color: '#8d714c' }); tinted.push([metal, 1, metal.color.clone()])
  const post = new THREE.BoxGeometry(.05, .62, .05), bar = new THREE.BoxGeometry(.04, .04, 12)
  const posts = new THREE.InstancedMesh(post, metal, 2 * 49), mtx = new THREE.Matrix4()
  for (let i = 0; i < 49; i++) for (const s of [0, 1]) posts.setMatrixAt(i * 2 + s, mtx.makeTranslation(CX + (s ? 1.75 : -1.75), .31, .6 + i * .25))
  scene.add(posts)
  for (const x of [-1.75, 1.75]) for (const y of [.14, .6]) mesh(bar, metal, CX + x, y, 6.6)
  for (const [tex, x, z, w, h] of [[bushL, -2.55, .7, 2.1, 1.14], [bushR, 2.45, .8, 1.35, .97], [bushL, -3.3, 3.2, 1.6, .87], [bushR, 3.2, 2.8, 1.35, .97]])
    mesh(new THREE.PlaneGeometry(w, h), mat(tex), x, h / 2 - .03, z)

  /* ---------- the doors ---------- */
  function doorSkin() {
    const c = document.createElement('canvas'); c.width = 128; c.height = 448; const g = c.getContext('2d')
    g.fillStyle = '#4a2410'; g.fillRect(0, 0, 128, 448)
    for (let x = 0; x < 128; x += 3) { g.fillStyle = `rgba(${x % 9 ? '20,8,2' : '170,100,50'},.18)`; g.fillRect(x, 0, 1.5, 448) }
    for (let r = 0; r < 5; r++) {
      const y = 12 + r * 87
      g.strokeStyle = '#2a1206'; g.lineWidth = 7; g.strokeRect(14, y, 100, 74); g.strokeStyle = '#b7793a'; g.lineWidth = 2; g.strokeRect(19, y + 5, 90, 64)
      g.save(); g.translate(64, y + 37); for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.ellipse(0, -13, 5, 12, 0, 0, 7); g.stroke() } g.restore()
      for (const [bx, by] of [[7, y], [121, y], [7, y + 74], [121, y + 74], [64, y + 37]]) { const s = g.createRadialGradient(bx - 2, by - 2, 0, bx, by, 6); s.addColorStop(0, '#ffe7a8'); s.addColorStop(1, '#8a5a18'); g.fillStyle = s; g.beginPath(); g.arc(bx, by, 5.5, 0, 7); g.fill() }
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
  }
  const wood = doorSkin()
  const doors = [-1, 1].map(side => {
    const hinge = new THREE.Group(); hinge.position.set(CX + side * 1.07, 0, -.34); scene.add(hinge)
    mesh(new THREE.PlaneGeometry(1.07, 3.72), mat(wood, .95), -side * .535, 1.86, 0, hinge)
    return { hinge, side }
  })

  /* ---------- inside: the corridor ---------- */
  const stone = (rx, ry, k) => { const c = document.createElement('canvas'); c.width = 128; c.height = 256; c.getContext('2d').drawImage(front.image, 318, 530, 108, 250, 0, 0, 128, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return mat(t, k, { alphaTest: 0 }) }
  const hall = new THREE.Group(); scene.add(hall)
  const side = stone(7, 1, .42), pillar = stone(1, 1, .9), roof = stone(2, 7, .25)
  for (const s of [-1, 1]) mesh(new THREE.PlaneGeometry(9.4, 3.75), side, CX + s * 1.09, 1.875, -5.1, hall).rotation.y = -s * Math.PI / 2
  mesh(new THREE.PlaneGeometry(2.2, 9.4), roof, CX, 3.74, -5.1, hall).rotation.x = Math.PI / 2
  hall.add(floor(2.18, 10, CX, -4.9, .85, [.7, .8], 1))
  const glow = document.createElement('canvas'); glow.width = glow.height = 64
  const gg = glow.getContext('2d'), lamp = gg.createRadialGradient(32, 32, 0, 32, 32, 32); lamp.addColorStop(0, '#fff6d8'); lamp.addColorStop(.18, '#ffb44acc'); lamp.addColorStop(1, '#ff8a1e00'); gg.fillStyle = lamp; gg.fillRect(0, 0, 64, 64)
  const lampMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glow), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  lampMat.map.colorSpace = THREE.SRGBColorSpace
  for (let i = 0; i < 4; i++) {
    const z = -1.6 - i * 2
    for (const s of [-1, 1]) {
      mesh(new THREE.BoxGeometry(.24, 3.4, .3), pillar, CX + s * .94, 1.7, z, hall)
      const l = new THREE.Sprite(lampMat); l.position.set(CX + s * .76, 1.7, z + .2); l.scale.setScalar(.7); hall.add(l)
    }
    mesh(new THREE.BoxGeometry(2.2, .36, .32), pillar, CX, 3.56, z, hall)
  }
  mesh(new THREE.PlaneGeometry(2.2, 3.86), new THREE.MeshBasicMaterial({ map: inner }), CX, 1.86, -9.6, hall)

  /* ---------- the frame, the sky, the rain ---------- */
  let W = 0, H = 0, view = 11.4, horizon = .73
  const rainCv = ui.querySelector('.rain'), rg = rainCv.getContext('2d')
  const drops = Array.from({ length: 260 }, (_, i) => [(i * 0.618034) % 1, (i * 0.414214) % 1, .6 + (i % 7) / 10])
  function size() {
    W = ui.clientWidth; H = ui.clientHeight
    gl.setPixelRatio(Math.min(devicePixelRatio, 1.75)); gl.setSize(W, H, false)
    rainCv.width = W; rainCv.height = H
    // wide screens fit the height, tall ones the width
    view = Math.max(11.6, 11.3 * H / W)
    const top = view > 11.6 ? 825 - view * 100 * .56 : -60
    horizon = (825 - top) / (view * 100)
  }
  size(); addEventListener('resize', size)

  const clamp = v => Math.min(1, Math.max(0, v)), span = (p, a, b) => clamp((p - a) / (b - a)), soft = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t
  const storm = new THREE.Color(.42, .47, .62), day = new THREE.Color(1, 1, 1), tint = new THREE.Color()
  const [cloudA, cloudB] = ui.querySelectorAll('.storm i'), sky = ui.querySelector('.gold-sky'), sun = ui.querySelector('.sun'), bow = ui.querySelector('.rainbow'), shine = ui.querySelector('.shine'), down = ui.querySelector('.down'), past = ui.querySelector('.past')
  const D = 14
  let p = -1, done = false

  function frame(q) {
    const clear = soft(span(q, .57, .72)), near = soft(span(q, .7, .83)), walkIn = soft(span(q, .83, .985))
    tint.copy(storm).lerp(day, clear)
    for (const [m, k, own] of tinted) m.color.copy(own).multiply(tint).multiplyScalar(k)
    for (const b of blocks) {
      const t = b.t0 < 0 ? 1 : span(q, b.t0, b.t0 + b.dur), left = (1 - t) ** 3, hop = t > .82 ? Math.sin((t - .82) / .18 * Math.PI) * .035 : 0
      b.g.visible = b.image.visible = t > 0
      b.g.position.set(b.x + b.from[0] * left, b.y + b.from[1] * left + hop, b.z + b.from[2] * left)
      b.g.rotation.set(left * .5, left * b.turn * 2, left * b.turn)
      b.image.position.set(b.g.position.x, -b.g.position.y, b.g.position.z)
      if (b.dust) { const d = span(q, b.t0 + b.dur * .7, b.t0 + b.dur * 1.9); b.dust.material.opacity = d > 0 && d < 1 ? Math.sin(d * Math.PI) * .75 : 0; b.dust.scale.set(.6 + d * 1.6, .35 + d * .8, 1) }
    }
    for (const [w, at] of compound) { const up = soft(span(q, at, at + .08)); w.visible = up > 0; w.scale.y = Math.max(.001, up); w.position.y = 1.575 * up }
    hall.visible = q > .34
    // the doors stand once the gateway is up, and swing inwards as we arrive
    const hung = soft(span(q, .31, .36)), open = soft(span(q, .76, .86))
    for (const d of doors) { d.hinge.visible = hung > 0; d.hinge.scale.y = Math.max(.001, hung); d.hinge.rotation.y = d.side * open * 1.52 }
    // the camera: square on, then up the walkway and through
    const z = mix(mix(D, 4.6, near), -7.4, walkIn), y = mix(.9, 1.75, near)
    cam.position.set(CX * near, y, z)
    cam.aspect = W / H
    cam.fov = mix(2 * Math.atan(view / 2 / D) * 180 / Math.PI, Math.min(64, 2 * Math.atan(view / 2 / D) * 180 / Math.PI), near)
    cam.setViewOffset(W, H, 0, mix(H / 2 - horizon * H, 0, near), W, H)
    cam.updateProjectionMatrix()
    gl.render(scene, cam)

    sky.style.opacity = clear
    cloudA.style.transform = `translateX(${-clear * 70}%)`; cloudB.style.transform = `translateX(${clear * 70}%)`
    sun.style.opacity = bow.style.opacity = soft(span(q, .62, .73))
    const light = soft(span(q, .9, .985))
    shine.style.opacity = light
    down.style.opacity = 1 - span(q, 0, .04)
    past.style.opacity = span(q, .02, .05) * (1 - light); past.style.visibility = q > .02 && q < .97 ? 'visible' : 'hidden'
    return clear
  }

  let clear = 0
  gsap.ticker.add((time, dt) => {
    const goal = clamp(scrollY / end()), arrived = goal >= .998
    if (arrived !== done) { done = arrived; ui.classList.toggle('done', done); document.documentElement.classList.toggle('intro', !done) }
    if (done && ui.dataset.gone) return
    ui.dataset.gone = done && getComputedStyle(ui).visibility === 'hidden' ? '1' : ''
    const next = p < 0 ? goal : p + (goal - p) * Math.min(1, dt / 90)
    if (Math.abs(next - p) > .0002 || ui.dataset.size !== `${W}x${H}`) { p = next; clear = frame(p); ui.dataset.size = `${W}x${H}` }
    rg.clearRect(0, 0, W, H)
    const wet = (1 - clear) * (1 - span(p, .72, .8))
    if (wet <= 0) return
    rg.strokeStyle = `rgba(205,222,255,${.42 * wet})`; rg.lineWidth = 1; rg.beginPath()
    for (const [x, y0, v] of drops.slice(0, Math.round(drops.length * wet))) {
      const y = (y0 + time * v * 1.3) % 1 * (H + 40) - 30, px = (x * W + y * .08) % W
      rg.moveTo(px, y); rg.lineTo(px + 2, y + 22 * v)
    }
    rg.stroke()
  })
}
