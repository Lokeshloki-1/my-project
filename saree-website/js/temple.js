// The way in: a temple that drops into place in three parts as you scroll, its doors, the sarees inside, then the shop.
// The stone is one photograph (img/temple/), so the carving is exactly as pictured.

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
  ui.innerHTML = `<div class="dawn"></div><div class="gold-sky"></div><div class="sun"></div><div class="inside"></div><canvas class="scene"></canvas><div class="beams"></div><div class="shine"></div><span class="down" aria-hidden="true"></span><button class="past">Skip to the shop ›</button>`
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
  const [front, inner, walk, guardL, guardR] = await Promise.all(['front', 'inner', 'walk', 'guard-l', 'guard-r'].map(load))
  const women = await Promise.all(['wine', 'royal', 'emerald', 'coral', 'turquoise', 'plum'].map(async id => { const t = await loader.loadAsync(`img/cut-${id}.webp`); t.colorSpace = THREE.SRGBColorSpace; return t }))

  const canvas = ui.querySelector('.scene')
  const gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, .1, 80)
  const X = px => (px - 545) / 100, Y = py => (915 - py) / 100
  const tinted = []   // materials that brighten with the sunrise: [material, strength, own colour]
  const mat = (map, k = 1, o = {}) => { const m = new THREE.MeshBasicMaterial({ map, alphaTest: .4, side: THREE.DoubleSide, ...o }); tinted.push([m, k, m.color.clone()]); return m }
  const mesh = (geo, m, x, y, z, into = scene) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); into.add(o); return o }

  // a rectangle of the photograph, W x H pixels of its texture
  function cut(x0, y0, x1, y1, W = 1091, H = 915) {
    const g = new THREE.PlaneGeometry((x1 - x0) / 100, (y1 - y0) / 100), uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * (x1 - x0)) / W, 1 - (y1 - uv.getY(i) * (y1 - y0)) / H)
    return g
  }

  /* ---------- the temple, in three parts ---------- */
  const face = mat(front), back = [.55, .42, .32, .24].map(k => mat(front, k))
  const DROP = 24
  // from py y0 to y1 of the photograph, landing between t0 and t1
  function part(y0, y1, t0, t1) {
    const g = new THREE.Group(), geo = cut(0, y0, 1091, y1)
    mesh(geo, face, X(545.5), Y((y0 + y1) / 2), 0, g)
    back.forEach((m, i) => mesh(geo, m, X(545.5), Y((y0 + y1) / 2), -.08 * (i + 1), g))
    scene.add(g)
    return { g, t0, dur: t1 - t0, base: Y(y1) }
  }
  const parts = [part(505, 915, .04, .2), part(235, 505, .24, .4), part(0, 235, .44, .6)]
  // the two guardians ride down in their niches
  for (const [tex, px] of [[guardL, 237], [guardR, 834]]) mesh(new THREE.PlaneGeometry(1.26, 2.38), mat(tex, 1.05), X(px), Y(631), .02, parts[0].g)

  // dust where each part lands
  const dot = document.createElement('canvas'); dot.width = dot.height = 64
  const dg = dot.getContext('2d'), puffGrad = dg.createRadialGradient(32, 32, 2, 32, 32, 32); puffGrad.addColorStop(0, '#e8cfa8cc'); puffGrad.addColorStop(1, '#e8cfa800'); dg.fillStyle = puffGrad; dg.fillRect(0, 0, 64, 64)
  const dustTex = new THREE.CanvasTexture(dot); dustTex.colorSpace = THREE.SRGBColorSpace
  parts.forEach((b, i) => {
    const half = [5.2, 4.6, 2.8][i]
    b.dust = Array.from({ length: 9 }, (_, k) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, transparent: true, depthWrite: false, opacity: 0 })); s.position.set(-half + k * half / 4, b.base, .5); scene.add(s); return s })
  })

  const CX = -.1
  // the wet stone floor, inside the doorway only
  const floor = (w, len, x, z, k, repeat) => {
    const t = walk.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.needsUpdate = true
    const o = mesh(new THREE.PlaneGeometry(w, len), mat(t, k, { alphaTest: 0 }), x, 0, z); o.rotation.x = -Math.PI / 2; return o
  }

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
  hall.add(floor(2.18, 9.3, CX, -5, .85, [.7, .8]))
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
  women.forEach((t, i) => mesh(new THREE.PlaneGeometry(1.7, 2.55), new THREE.MeshBasicMaterial({ map: t, alphaTest: .5 }), CX + (i % 2 ? .56 : -.56), 1.25, -1.1 - i * .95, hall))

  /* ---------- the frame and the sunrise ---------- */
  let W = 0, H = 0, view = 11.4, horizon = .73
  function size() {
    W = ui.clientWidth; H = ui.clientHeight
    gl.setPixelRatio(Math.min(devicePixelRatio, 1.75)); gl.setSize(W, H, false)
    // wide screens fit the height, tall ones the width; the temple stands in the middle
    view = Math.max(10.4, 11.2 * H / W)
    horizon = (825 - (450 - view * 50)) / (view * 100)
  }
  size(); addEventListener('resize', size)

  const clamp = v => Math.min(1, Math.max(0, v)), span = (p, a, b) => clamp((p - a) / (b - a)), soft = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t
  const early = new THREE.Color(.6, .52, .62), day = new THREE.Color(1, 1, 1), tint = new THREE.Color()
  const beams = ui.querySelector('.beams'), inside = ui.querySelector('.inside'), sky = ui.querySelector('.gold-sky'), sun = ui.querySelector('.sun'), shine = ui.querySelector('.shine'), down = ui.querySelector('.down'), past = ui.querySelector('.past')
  const D = 14
  let p = -1, done = false

  function frame(q) {
    const rise = soft(span(q, 0, .68)), near = soft(span(q, .66, .8)), walkIn = soft(span(q, .8, .985))
    tint.copy(early).lerp(day, rise)
    for (const [m, k, own] of tinted) m.color.copy(own).multiply(tint).multiplyScalar(k)
    for (const b of parts) {
      // falls faster and faster, then settles with one small bounce
      const t = span(q, b.t0, b.t0 + b.dur), fall = 1 - (t / .85) ** 2, hop = t > .85 ? Math.sin((t - .85) / .15 * Math.PI) * .09 : 0
      b.g.visible = t > 0
      b.g.position.y = t < .85 ? DROP * fall : hop
      const d = span(q, b.t0 + b.dur * .85, b.t0 + b.dur * 1.5)
      b.dust.forEach((s, k) => { s.material.opacity = d > 0 && d < 1 ? Math.sin(d * Math.PI) * .7 : 0; s.scale.set(.8 + d * (1.6 + k % 3 * .4), .45 + d * .8, 1) })
    }
    // the doors come down with the walls, and swing inwards as we arrive
    const open = soft(span(q, .72, .85))
    hall.visible = q > parts[0].t0 + parts[0].dur
    for (const d of doors) { d.hinge.visible = parts[0].g.visible; d.hinge.position.y = parts[0].g.position.y; d.hinge.rotation.y = d.side * open * 1.52 }
    // the camera: square on, then straight up to the door and through
    const z = mix(mix(D, 4.6, near), -7.4, walkIn), y = mix(.9, 1.75, near)
    cam.position.set(CX * near, y, z)
    cam.aspect = W / H
    cam.fov = mix(2 * Math.atan(view / 2 / D) * 180 / Math.PI, Math.min(64, 2 * Math.atan(view / 2 / D) * 180 / Math.PI), near)
    cam.setViewOffset(W, H, 0, mix(H / 2 - horizon * H, 0, near), W, H)
    cam.updateProjectionMatrix()
    gl.render(scene, cam)

    // sunrise: the sun comes into the sky from above, and its light pours down
    sky.style.opacity = rise
    sun.style.opacity = soft(span(q, 0, .12))
    sun.style.transform = `translateY(${(rise - 1) * H * .22}px) scale(${mix(.7, 1.1, rise)})`
    beams.style.opacity = rise * (1 - near)
    inside.style.opacity = soft(span(q, .7, .8))      // indoors, the sky is left behind
    const light = soft(span(q, .93, .99))
    shine.style.opacity = light
    down.style.opacity = 1 - span(q, 0, .04)
    past.style.opacity = span(q, .02, .05) * (1 - light); past.style.visibility = q > .02 && q < .97 ? 'visible' : 'hidden'
  }

  gsap.ticker.add((_, dt) => {
    const goal = clamp(scrollY / end()), arrived = goal >= .998
    if (arrived !== done) { done = arrived; ui.classList.toggle('done', done); document.documentElement.classList.toggle('intro', !done) }
    if (done && ui.dataset.gone) return
    ui.dataset.gone = done && getComputedStyle(ui).visibility === 'hidden' ? '1' : ''
    const next = p < 0 ? goal : p + (goal - p) * Math.min(1, dt / 90)
    if (Math.abs(next - p) > .0002 || ui.dataset.size !== `${W}x${H}`) { p = next; frame(p); ui.dataset.size = `${W}x${H}` }
  })
}
