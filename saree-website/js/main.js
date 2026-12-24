import { SHOP, COLLECTIONS, SAREES, byId, rupees } from './catalogue.js'
import { Silk, rgb } from './silk.js'
import { $, $$, pic, worn, add, openDetail, initShop, BODIES, BORDERS, MOTIFS, ownWeave } from './shop.js'

gsap.registerPlugin(ScrollTrigger, SplitText, Flip)
ScrollTrigger.config({ ignoreMobileResize: true })
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const mouse = matchMedia('(any-hover: hover) and (any-pointer: fine)').matches
const lerp = (a, b, t) => a + (b - a) * t, clamp = gsap.utils.clamp(0, 1)
const NEW = ['arakku', 'mayil', 'rani', 'jamun'].map(i => byId[i])
const HERO = ['arakku', 'mayil', 'manjal', 'jamun', 'rani', 'kili', 'karaikudi', 'nila'].map(i => byId[i])

/* ---------- content ---------- */
initShop(still)
// a window: the curtain and the girl behind it wear the same saree
const win = (a, low) => `<span class="win"><span style="--c:${a.card}"><img class="in" src="${worn(a)}" alt=""><img class="cur l" src="img/curtain-${a.id}.webp" alt=""><img class="cur r" src="img/curtain-${a.id}.webp" alt=""><em>From ${rupees(low)}</em></span></span>`
const WINDOWS = COLLECTIONS.map(c => { const two = SAREES.filter(s => s.in === c.id); return { c, html: win(two[0], Math.min(...two.map(s => s.price))) } })
$('.m-rail').innerHTML = WINDOWS.map(w => `<div class="m-arch">${w.html}</div>`).join('')
const swatch = cls => HERO.map((s, i) => `<button class="${cls}" ${cls && 'data-magnetic'} data-i="${i}" aria-label="${s.name}" aria-pressed="${!i}" style="background-image:url(${pic(s)})"></button>`).join('')
$('.swatches').innerHTML = swatch('sw'); $('.m-sw').innerHTML = swatch('')
$('.cards').innerHTML = NEW.map(s => `<button class="card" data-id="${s.id}" style="--c:${s.card}"><div class="pic"><img src="${pic(s)}" alt=""></div><i class="sheen"></i><span>${s.name}<small>${rupees(s.price)}</small></span></button>`).join('')
$('.arches').innerHTML = WINDOWS.map(({ c, html }) => `<button class="arch" data-coll="${c.id}">${html}${c.name}<small>${c.line}</small></button>`).join('')
const hook = '<svg viewBox="0 0 200 78" fill="none"><path d="M100 40V27c0-7 13-8 13-17a12 12 0 0 0-24-2" stroke="#8d8388" stroke-width="4" stroke-linecap="round"/><path d="M14 72 Q60 40 100 38 Q140 40 186 72" stroke="#7a431f" stroke-width="13" stroke-linecap="round"/><path d="M16 69 Q60 37 100 35 Q140 37 184 69" stroke="#b77643" stroke-width="3" stroke-linecap="round"/></svg>'
$('.rack').insertAdjacentHTML('beforeend', `<div class="line" style="display:flex">${SAREES.map(s => `<button class="hang" data-id="${s.id}" data-in="${s.in}"><span class="sway">${hook}<img src="img/hang-${s.id}.webp" alt="" width="620" height="900"></span><span class="tag">${s.name}<small>${rupees(s.price)}</small></span></button>`).join('')}</div>`)
$('.chips').innerHTML = [{ id: '', name: 'All' }, ...COLLECTIONS].map(c => `<button data-f="${c.id}" aria-pressed="${!c.id}">${c.name}</button>`).join('')
const radios = (id, name, list, dot, on) => $(id).insertAdjacentHTML('beforeend', Object.keys(list).map((k, i) => `<label title="${k}"><input type="radio" name="${name}" value="${k}" ${i === on ? 'checked' : ''} aria-label="${k}">${dot ? `<i style="background:${list[k]}"></i>` : `<b>${k}</b>`}</label>`).join(''))
radios('#fBody', 'body', BODIES, true, 1); radios('#fBorder', 'border', BORDERS, true, 1); radios('#fMotif', 'motif', MOTIFS, false, 0)

/* ---------- live silk ---------- */
const make = (id, o) => new Silk($(id), o)
const home = make('#silkHome', { fold: 11, seed: .4 }), foot = make('#silkFoot', { fold: 13, seed: .9, maxWidth: 1400 }), loom = make('#silkLoom', { mode: 2, maxWidth: 900 })
const silks = [home, foot, loom]
let heroNow = HERO[0]
home.set(heroNow.weave); foot.set(byId.mayil.weave, { ...byId.arakku.weave, body: '#6d0a1e', motif: 0, border: '#4b0614', borderW: .16 })

function wipe(silk, next, dur = 1.7, end = () => {}) {
  if (silk.tw) { silk.tw.kill(); silk.set(silk.b) }
  silk.set(silk.a, next); silk.wipe = 0; silk.dirty = 1
  const done = () => { silk.set(next); silk.wipe = 0; silk.tw = null; silk.dirty = 1; end() }
  if (still) return done(), silk.draw()
  silk.tw = gsap.to(silk, { wipe: 1, duration: dur, ease: 'power2.inOut', onUpdate: () => silk.dirty = 1, onComplete: done })
}
const girlA = $('.girl.a'), girlB = $('.girl.b')
girlA.src = worn(heroNow)
function showSilk(i) {
  heroNow = HERO[i]
  $$('.sw,.m-sw button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === i))
  $('.silkname').textContent = `${heroNow.name}, ${rupees(heroNow.price)}`
  $('.m-price').innerHTML = `${heroNow.name}<br>${rupees(heroNow.price)}`
  const [r, g, b] = rgb(heroNow.weave.body); $('.home').classList.toggle('pale', .3 * r + .59 * g + .11 * b > .62)
}
showSilk(0)
// Touch a colour: one wave of silk crosses the screen and dresses her as it passes.
async function dress(i) {
  if (HERO[i] === heroNow) return
  showSilk(i); const s = heroNow
  const ready = new Image(); ready.src = worn(s); await ready.decode().catch(() => {})
  if (s !== heroNow) return // another colour was picked meanwhile
  if (girlB.dataset.on) girlA.src = girlB.src
  girlB.src = ready.src; girlB.dataset.on = 1
  if (!still) { girlB.style.clipPath = 'inset(0 100% 0 0)'; girlB.style.visibility = 'visible' }
  wipe(home, s.weave, 1.5, () => { girlA.src = worn(s); girlA.decode().catch(() => {}).then(() => { if (s === heroNow) { girlB.style.visibility = 'hidden'; delete girlB.dataset.on } }) })
}
// same edge as the wave in the silk shader
function girlEdge() {
  const asp = home.canvas.width / home.canvas.height, ln = home.wipe * (asp + .5) - .25, t = home.time, h = girlB.offsetHeight, top = girlB.offsetTop, H = girlB.parentNode.offsetHeight, pts = ['0% 0%']
  for (let i = 0; i <= 24; i++) { const y = i / 24, py = 1 - (top + y * h) / H; pts.push(`${((ln - .07 * Math.sin(py * 5 + t * .8) - .03 * Math.sin(py * 13 - t)) / asp * 100).toFixed(2)}% ${(y * 100).toFixed(1)}%`) }
  girlB.style.clipPath = `polygon(${pts.join()},0% 100%)`
}
for (const box of ['.swatches', '.m-sw']) {
  let wait; const go = e => { const b = e.target.closest('[data-i]'); clearTimeout(wait); if (b) return +b.dataset.i }
  $(box).onclick = e => { const i = go(e); if (i >= 0) dress(i) }
  $(box).onpointerover = e => { if (e.pointerType !== 'mouse') return; const i = go(e); if (i >= 0) wait = setTimeout(dress, 140, i) }
  $(box).onpointerleave = () => clearTimeout(wait)
}
addEventListener('load', () => HERO.forEach(s => { new Image().src = worn(s) }))

function sizeSilks() {
  for (const s of silks) { const c = s.canvas; if (c.offsetWidth && s.size(c.offsetWidth, c.offsetHeight)) s.dirty = 1 }
  document.fonts.load('80px Rozha').then(() => { foot.text((g, w, h) => {
    let f = h * .6; g.font = `${f}px Rozha`; f = Math.min(f, f * w * .84 / g.measureText(SHOP.name).width)
    g.font = `${f}px Rozha`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(SHOP.name, w / 2, h * .42) }); foot.dirty = 1; if (still) foot.draw() })
}

/* ---------- the monitor ---------- */
const stage = $('#stage'), tilt = $('.tilt'), mirror = $('.mirror').getContext('2d')
let L = {}
function layout() {
  const vw = document.documentElement.clientWidth, vh = stage.offsetHeight === 0 || still ? innerHeight : stage.offsetHeight, tall = vw < 821 || vw < vh
  const sw = tall ? 960 : vw, sh = Math.round(sw * .5625)
  L = { vw, vh, tall, sw, sh,
    rest: tall ? Math.min(vw * .9 / sw, .8) : .53, restX: tall ? 0 : vw * .178, restY: tall ? vh * .11 : -vh * .035,
    mid: Math.min(vw * (tall ? .94 : .74) / sw, vh * .6 / sh), cover: Math.max(vw / sw, vh / sh) * 1.12 }
  stage.style.setProperty('--sw', sw + 'px'); stage.style.setProperty('--sh', sh + 'px')
}
layout()

// One writer for .tilt: entrance + pointer + breathing, all fading as the camera closes in.
const E = still ? { z: 0, rx: 0, ry: 0 } : { z: -9000, rx: 34, ry: -80 }
const ptr = { x: 0, y: 0, tx: 0, ty: 0, cx: innerWidth / 2, cy: innerHeight / 2, px: 0, py: 0 }
let calm = 1, stageP = 0, coll = 0, frame = 0, slow = 0
function tick(t, dt) {
  frame++
  const k = 1 - Math.exp(-dt / 130)
  ptr.x = lerp(ptr.x, ptr.tx, k); ptr.y = lerp(ptr.y, ptr.ty, k)
  if (stageP < .8) {
    tilt.style.transform = `translate3d(0,${Math.sin(t * .9) * 5 * calm}px,${E.z}px) rotateX(${E.rx - ptr.y * 5 * calm}deg) rotateY(${E.ry + ptr.x * 8 * calm}deg)`
    $('.glare').style.transform = `translateX(${(ptr.x * -9 - stageP * 60).toFixed(2)}%)`
    $('.follow').style.transform = `translate(${ptr.px}px,${ptr.py}px)`
    $('.lamp').style.transform = `translate(${ptr.x * 3}%,${ptr.y * 3}%)`
  }
  if (stageP < .5) {
    home.time = t; home.draw(); if (home.tw) girlEdge()
    if (frame % 5 === 0) { mirror.globalAlpha = 1; mirror.drawImage(home.canvas, 0, 0, 96, 54); if (coll) { mirror.globalAlpha = coll; mirror.fillStyle = '#fff'; mirror.fillRect(0, 0, 96, 54) } }
  }
  if (foot.live) { foot.time = t; foot.draw() }
  if (loom.live && loom.dirty) { loom.draw(); loom.dirty = 0 }
  // drop silk resolution on slow devices
  if (dt > 26 && dt < 200) slow++; else slow = Math.max(0, slow - .5)
  if (slow > 45) { slow = 0; for (const s of silks) s.maxWidth = Math.max(420, s.maxWidth * .7); sizeSilks() }
}

const peek = { v: 0 } // the window the camera flies into
function story() {
  const h1 = SplitText.create('h1', { type: 'words,chars', tag: 'div', wordsClass: 'w' })
  gsap.set('.shelf', { visibility: 'hidden' })
  const mon = '.monitor'
  gsap.set(mon, { x: () => L.restX, y: () => L.restY, scale: () => L.rest, rotationY: -15, rotationX: 3 })

  const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: {
    trigger: stage, start: 'top top', end: () => '+=' + L.vh * (L.tall ? 5 : 6.5), pin: true, scrub: 1, invalidateOnRefresh: true,
    onRefreshInit: layout, onUpdate: s => { stageP = s.progress; rush(s.getVelocity()) } } })
  // 0–20 the words leave, the monitor turns and comes forward
  tl.to('h1 .w', { yPercent: -120, rotationX: 70, opacity: 0, stagger: 1.4, duration: 8, ease: 'power2.in' }, 1)
    .to('.swatches,.silkname', { y: -60, opacity: 0, duration: 7, ease: 'power2.in' }, 2)
    .to('.intro', { visibility: 'hidden', duration: .1 }, 16)
    .to('.cue', { opacity: 0, duration: 3 }, 0)
    .to(mon, { x: 0, y: () => L.vh * (L.tall ? .12 : -.025), scale: () => L.mid, rotationY: 13, rotationX: -2, duration: 21, ease: 'power1.inOut' }, 1)
    .to('.room', { scale: 1.16, duration: 58 }, 0)
    .to(mon, { rotationY: 0, rotationX: 0, duration: 22, ease: 'sine.inOut' }, 22)
  // 28–40 home opens into the collection
    .to('.home', { scale: 1.25, duration: 14 }, 26)
    .fromTo('.coll', { clipPath: 'ellipse(0% 0% at 50% 108%)' }, { clipPath: 'ellipse(125% 135% at 50% 108%)', duration: 11, ease: 'power2.inOut' }, 28)
    .fromTo('.m-head', { yPercent: 160 }, { yPercent: 0, duration: 7, ease: 'power3.out' }, 31)
  // 30–44 the curtained windows slide in from right to left
    .fromTo('.m-arch', { x: () => L.sw * 1.05, rotationY: -50, transformPerspective: 1200 }, { x: 0, rotationY: 0, stagger: 1, duration: 10, ease: 'power2.out' }, 30)
  // 46–53 the third curtain opens and the camera goes to her saree
    .to(peek, { v: 1, duration: 6, ease: 'power2.inOut', onUpdate: () => peek.draw?.() }, 45)
    .to('.m-rail', { scale: 7.8, x: () => L.sw * (.45 - .153 * 2 - .0675), y: () => -L.sh * .23, transformOrigin: () => `${L.sw * (.153 * 2 + .0675)}px 81%`, duration: 10, ease: 'power2.in' }, 51)
    .to('.m-head', { yPercent: -260, duration: 5, ease: 'power2.in' }, 50)
  // 58–74 a new collection opens while the camera enters the screen
    .fromTo('.fresh', { clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)', duration: 10, ease: 'power2.inOut' }, 60)
    .to(mon, { scale: () => L.cover, y: 0, duration: 21, ease: 'power2.inOut' }, 57)
    .to('.room', { scale: 1.9, duration: 20, ease: 'power2.in' }, 58)
    .to('.glare', { opacity: 0, duration: 6 }, 68)
  // 70–94 sarees come out of the screen
    .set('.shelf', { visibility: 'visible' }, 62)
  const cards = $$('.card')
  tl.fromTo(cards, {
    x: (i, c) => (L.vw / 2 - (c.offsetLeft + c.offsetParent.offsetLeft + c.offsetWidth / 2)) * .82,
    y: (i, c) => (L.vh / 2 - (c.offsetTop + c.offsetParent.offsetTop + c.offsetHeight / 2)) * .8,
    z: -1900, rotationY: i => (i % 2 ? 1 : -1) * (70 + i * 12), rotationX: 18, opacity: 0 },
    { keyframes: [{ opacity: 1, z: -1100, rotationX: 8, duration: 4 }, { x: 0, y: 0, z: 190, rotationY: i => (i - 1.5) * -14, rotationX: -5, duration: 10, ease: "power1.inOut" }, { z: 0, rotationY: 0, rotationX: 0, duration: 6, ease: 'power2.out' }], stagger: 1.7 }, 63)
    .fromTo('.shelf h2', { clipPath: 'inset(0 0 100% 0)', yPercent: 70 }, { clipPath: 'inset(-10% 0 -10% 0)', yPercent: 0, duration: 8, ease: 'power3.out' }, 82)
    .to({}, { duration: 7 }, 93)
    .set(stage, { backgroundColor: '#f7f4f6' }, 80).set('.room,.scene', { visibility: 'hidden' }, 80)
  tl.eventCallback('onUpdate', () => { const n = tl.time(); calm = clamp(1 - (n - 45) / 15); coll = clamp((n - 30) / 8)
    stage.classList.toggle('at-home', n < 27); stage.classList.toggle('at-arch', n > 40 && n < 50) })
  stage.classList.add('at-home')

  // sideways motion blur on the sliding windows, only while they really move
  const blur = $('#rush feGaussianBlur'), rail = $('.m-rail'); let bl = 0
  function rush(v) { if (!mouse) return; bl = Math.min(14, Math.abs(v) / 260); const on = tl.time() > 30 && tl.time() < 45 && bl > 1.5
    blur.setAttribute('stdDeviation', on ? `${bl.toFixed(1)} 0` : '0 0'); rail.style.filter = on ? 'url(#rush)' : '' }
  gsap.ticker.add(() => { if (bl > 0 && !ScrollTrigger.isScrolling()) { bl = 0; rail.style.filter = '' } })

  // preloader: exactly 2 s, then the entrance
  const top = scrollY < 40
  const inT = gsap.timeline({ paused: true })
    .to(E, { z: 0, rx: 0, ry: 0, duration: 2.3, ease: 'expo.out' }, 0)
    .fromTo('.room', { opacity: 0 }, { opacity: 1, duration: 1.2 }, 0)
    .from(h1.chars, { yPercent: 115, rotationX: -80, opacity: 0, filter: 'blur(14px)', stagger: .032, duration: 1, ease: 'power4.out' }, .55)
    .from('.sw', { scale: 0, rotation: -120, stagger: .06, duration: .7, ease: 'back.out(1.6)', clearProps: 'transform' }, 1.4)
    .from('.silkname,.cue', { clipPath: 'inset(0 100% 0 0)', duration: .8, ease: 'power3.inOut', clearProps: 'clipPath' }, 1.6)
  if (!top) { inT.progress(1); E.z = E.rx = E.ry = 0 }
  gsap.timeline({ onComplete: () => $('#loader').remove() })
    .to('.glow', { opacity: 1, scale: .75, duration: 1.7, ease: 'power2.inOut' }, 0)
    .fromTo('.ring3d', { rotationX: 78, rotationY: 0, scale: .5, opacity: 0 }, { rotationX: 30, rotationY: 400, scale: 1, opacity: 1, duration: 1.7, ease: 'power2.inOut' }, 0)
    .fromTo('#loader .mark', { scale: .7, opacity: 0 }, { scale: 1, opacity: 1, duration: .9, ease: 'power3.out' }, .55)
    .to('.ring3d', { rotationX: 0, rotationY: 540, scale: 9, duration: .75, ease: 'power3.in' }, 1.55)
    .to('#loader .mark', { scale: 1.5, opacity: 0, duration: .4, ease: 'power2.in' }, 1.6)
    .to('.glow', { scale: 2.6, duration: .7, ease: 'power3.in' }, 1.55)
    .call(() => inT.play(), null, 1.85)
    .to('#loader', { opacity: 0, duration: .5 }, 2)
}

/* ---------- windows: slide in by scroll, open under the mouse or a tap ---------- */
function windows() {
  const phone = L.vw < 821, all = []
  // el: the window; auto: an extra 0..1 that scrolling controls
  const curtain = (el, auto) => {
    const [l, r] = $$('.cur', el), girl = $('.in', el), st = { h: 0 }
    const draw = () => { const v = Math.max(auto.v, st.h), k = 1 - v * .8
      l.style.transform = `scaleX(${k}) skewX(${v * 5}deg)`; r.style.transform = `scaleX(${k}) skewX(${v * -5}deg)`; girl.style.transform = `translateY(${(1 - v) * 7}%) scale(${1.32 + v * .08})` }
    const o = { el, open: false, hand(on) { if (on) all.forEach(w => w !== o && w.open && w.hand(false)); o.open = on
      gsap.to(st, { h: on ? 1 : 0, duration: still ? 0 : on ? .95 : 1.1, ease: on ? 'power3.out' : 'power2.inOut', onUpdate: draw, overwrite: 'auto' }) } }
    auto.draw = draw; draw(); all.push(o)
    el.addEventListener('pointerenter', e => e.pointerType === 'mouse' && o.hand(true))
    el.addEventListener('pointerleave', e => e.pointerType === 'mouse' && o.hand(false))
    return o
  }
  $$('.m-arch').forEach((el, i) => { const o = curtain(el, i === 2 ? peek : { v: 0 }); el.onclick = e => e.pointerType !== 'mouse' && o.hand(!o.open) })
  $$('.arch').forEach((a, i) => {
    const auto = { v: 0 }, o = curtain(a, auto)
    a.addEventListener('focus', () => a.matches(':focus-visible') && o.hand(true)); a.addEventListener('blur', () => o.hand(false))
    // first tap opens the curtain, the next one (or a mouse click) goes to those sarees
    a.onclick = e => { if (e.pointerType === 'touch' && !o.open && auto.v < .8) return o.hand(true)
      filter(a.dataset.coll); $('#rail').scrollIntoView({ behavior: still ? 'auto' : 'smooth' }) }
    if (still) return
    if (phone) gsap.to(auto, { keyframes: { v: [0, 1, 1, 0], easeEach: 'power1.inOut' }, ease: 'none', onUpdate: auto.draw, scrollTrigger: { trigger: a, start: 'top 72%', end: 'bottom 22%', scrub: .6 } })
    else gsap.fromTo(a, { x: () => innerWidth * 1.02, rotationY: -55, transformPerspective: 1300 }, { x: 0, rotationY: 0, ease: 'power2.out', scrollTrigger: { trigger: '#collections', start: `top ${92 - i * 5}%`, end: `top ${46 - i * 6}%`, scrub: .8, invalidateOnRefresh: true } })
  })
}

/* ---------- the rail: hangers swing with real speed ---------- */
const rack = $('.rack'), hangs = $$('.hang').map((el, i) => ({ el, sw: $('.sway', el), a: 0, v: 0, k: .012 + (i * 7 % 5) * .0016 }))
let filter
function rail() {
  const line = $('.line'); let last = 0, live = false
  const kick = f => hangs.forEach(h => h.v += f * (.7 + Math.random() * .6))
  filter = id => {
    $$('.chips button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === id))
    const state = Flip.getState(hangs.map(h => h.el))
    hangs.forEach(h => h.el.style.display = !id || h.el.dataset.in === id ? '' : 'none')
    rack.scrollLeft = 0
    if (still) return
    kick(1.6)
    Flip.from(state, { duration: .9, ease: 'power3.inOut', stagger: .03,
      onEnter: e => gsap.fromTo(e, { x: innerWidth * .6 }, { x: 0, duration: 1, stagger: .05, ease: 'power3.out' }) })
  }
  $('.chips').onclick = e => { const b = e.target.closest('button'); if (b) filter(b.dataset.f) }
  $('.arrows').onclick = e => { const b = e.target.closest('button'); if (b) rack.scrollBy({ left: b.dataset.go * innerWidth * .6, behavior: still ? 'auto' : 'smooth' }) }
  line.onclick = e => { const h = e.target.closest('.hang'); if (h) openDetail(h.dataset.id, $('.sway', h), still) }
  if (still) return
  hangs.forEach(h => h.el.onpointerenter = e => { if (e.pointerType === 'mouse') h.v += e.movementX > 0 ? 1.1 : -1.1 })
  gsap.fromTo(line, { x: () => innerWidth * .7 }, { x: 0, ease: 'none', scrollTrigger: { trigger: '#rail', start: 'top 85%', end: 'top 12%', scrub: .8, invalidateOnRefresh: true } })
  new IntersectionObserver(([e]) => { live = e.isIntersecting; last = NaN }).observe(rack)
  gsap.ticker.add((t, dt) => {
    if (!live) return
    const pos = gsap.getProperty(line, 'x') - rack.scrollLeft, d = isNaN(last) ? 0 : gsap.utils.clamp(-60, 60, pos - last); last = pos
    const n = Math.min(3, Math.max(1, Math.round(dt / 16.7)))
    for (const h of hangs) { for (let i = 0; i < n; i++) { h.v += d * .016 / n - h.a * h.k; h.v *= .955; h.a = gsap.utils.clamp(-24, 24, h.a + h.v) }
      h.sw.style.transform = `rotate(${h.a.toFixed(2)}deg) skewX(${(-h.v * 1.6).toFixed(2)}deg)` }
  })
}

/* ---------- the loom: scroll weaves the cloth ---------- */
function loomSection() {
  const val = n => $(`#loom input[name=${n}]:checked`).value, now = () => [val('body'), val('border'), val('motif')]
  const price = () => $('#loomPrice').textContent = rupees(MOTIFS[val('motif')][1])
  loom.set(ownWeave(...now())); price(); loom.dirty = 1
  $('#loom').onchange = () => { price(); wipe(loom, ownWeave(...now()), 1.3) }
  $('#loomAdd').onclick = () => add(['own', ...now()].join('|'))
  if (still) return
  const cloth = $('#silkLoom'), reed = $('.reed'), sh = $('.shuttle')
  const fits = $('#loom').offsetHeight <= innerHeight + 4 // on very short screens it scrolls normally, so no button is ever cut off
  if (fits) ScrollTrigger.create({ trigger: '#loom', start: 'top top', end: '+=170%', pin: true })
  const o = { p: .1 }
  const draw = () => { const H = reed.parentNode.offsetHeight * .92, W = reed.parentNode.offsetWidth
    cloth.style.clipPath = `inset(0 0 ${(1 - o.p) * 100}% 0)`; reed.style.transform = `translate3d(0,${o.p * H}px,14px)`
    sh.style.transform = `translate3d(${(.5 - .5 * Math.cos(o.p * Math.PI * 22)) * W * .65}px,${o.p * H + H * .055}px,26px)` }
  draw()
  gsap.to(o, { p: 1, ease: 'none', onUpdate: draw, scrollTrigger: { trigger: '#loom', start: 'top 45%', end: () => '+=' + innerHeight * (fits ? 2 : .7), scrub: .8, invalidateOnRefresh: true } })
  gsap.fromTo('.frame', { rotationX: 34, rotationY: -26, scale: .86 }, { rotationX: 9, rotationY: 5, scale: 1, ease: 'none', scrollTrigger: { trigger: '#loom', start: 'top 80%', end: () => '+=' + innerHeight * 2.4, scrub: 1, invalidateOnRefresh: true } })
}

/* ---------- pointer: light, tilt, magnets, cursor ---------- */
function pointer() {
  const cur = $('#cursor'), cx = gsap.quickTo(cur, 'x', { duration: .35, ease: 'power3' }), cy = gsap.quickTo(cur, 'y', { duration: .35, ease: 'power3' })
  const fx = gsap.quickTo(ptr, 'px', { duration: 1, ease: 'power3' }), fy = gsap.quickTo(ptr, 'py', { duration: 1, ease: 'power3' })
  let seen = false
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return
    if (!seen) { seen = true; document.documentElement.classList.add('finecursor'); gsap.set(cur, { x: e.clientX, y: e.clientY }); gsap.to('.follow', { opacity: 1, duration: 1 }) }
    ptr.tx = e.clientX / innerWidth * 2 - 1; ptr.ty = e.clientY / innerHeight * 2 - 1
    fx(e.clientX); fy(e.clientY)
    const hit = e.target.closest?.('button,a,label,input'); cur.classList.toggle('on', !!hit)
    const m = e.target.closest?.('[data-magnetic]')
    if (m) { const r = m.getBoundingClientRect(), mx = gsap.getProperty(m, 'x'), my = gsap.getProperty(m, 'y'), ox = r.x - mx + r.width / 2, oy = r.y - my + r.height / 2
      gsap.to(m, { x: (e.clientX - ox) * .32, y: (e.clientY - oy) * .32, duration: .4, overwrite: 'auto' }); cx(lerp(e.clientX, ox, .4)); cy(lerp(e.clientY, oy, .4))
      if (!m.mag) { m.mag = 1; m.addEventListener('pointerleave', () => { m.mag = 0; gsap.to(m, { x: 0, y: 0, duration: .9, ease: 'elastic.out(1,.4)', overwrite: 'auto' }) }, { once: true }) }
    } else { cx(e.clientX); cy(e.clientY) }
    const r = stage.querySelector('.screen').getBoundingClientRect(), a = r.width / r.height
    home.ptr = [(e.clientX - r.x) / r.width * a, 1 - (e.clientY - r.y) / r.height, 1]
  }, { passive: true })
  // cards turn toward the pointer, light slides over them
  $$('.card').forEach(c => {
    const p = $('.pic', c), all = [p, $('.sheen', c), $('span', c)]
    c.onpointermove = e => { if (e.pointerType !== 'mouse') return; const r = c.getBoundingClientRect(), x = (e.clientX - r.x) / r.width, y = (e.clientY - r.y) / r.height
      c.style.setProperty('--mx', x * 100 + '%'); c.style.setProperty('--my', y * 100 + '%'); c.style.setProperty('--on', 1)
      gsap.to(all, { rotationY: (x - .5) * 20, rotationX: (.5 - y) * 16, transformPerspective: 900, duration: .5, overwrite: 'auto' }) }
    c.onpointerleave = () => { c.style.setProperty('--on', 0); gsap.to(all, { rotationY: 0, rotationX: 0, duration: .9, ease: 'elastic.out(1,.5)', overwrite: 'auto' }) }
  })
}

/* ---------- start ---------- */
$('.cards').onclick = e => { const c = e.target.closest('.card'); if (c) openDetail(c.dataset.id, c, still) }
sizeSilks()
if (still) { gsap.set('.monitor', { x: L.restX, y: L.restY, scale: L.rest, rotationY: -12 }); home.time = 3; home.draw(); windows(); rail(); loomSection(); loom.draw(); foot.wipe = 1; foot.draw()
} else {
  story(); windows(); rail(); loomSection()
  gsap.fromTo(foot, { wipe: 0 }, { wipe: 1, ease: 'none', scrollTrigger: { trigger: '#silkFoot', start: 'top 80%', end: 'bottom bottom', scrub: 1 } })
  for (const s of [foot, loom]) new IntersectionObserver(([e]) => { s.live = e.isIntersecting; s.dirty = 1 }).observe(s.canvas)
  gsap.ticker.add((t, dt) => tick(t, dt))
  if (mouse) pointer()
}
let rT; addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { layout(); sizeSilks(); if (still) { gsap.set('.monitor', { x: L.restX, y: L.restY, scale: L.rest }); silks.forEach(s => s.draw()) } }, 200) })
addEventListener('load', () => ScrollTrigger.refresh())
