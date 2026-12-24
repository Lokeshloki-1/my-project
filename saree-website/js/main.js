import { SHOP, COLLECTIONS, SAREES, WORN, byId, rupees } from './catalogue.js'
import { Silk, rgb } from './silk.js'
import { $, $$, pic, worn, add, openDetail, initShop, BODIES, BORDERS, MOTIFS, ownWeave } from './shop.js'
import { initLook } from './look.js'
import { initEndless, initForever, initBridal } from './scenes.js'

gsap.registerPlugin(ScrollTrigger, SplitText, Flip)
ScrollTrigger.config({ ignoreMobileResize: true })
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const mouse = matchMedia('(any-hover: hover) and (any-pointer: fine)').matches
const lerp = (a, b, t) => a + (b - a) * t
const go = id => $(id).scrollIntoView({ behavior: still ? 'auto' : 'smooth' })

/* ---------- content ---------- */
initShop(still)
// a window: the curtain, and behind it the woman wearing the same colour
const win = (a, low) => `<span class="win"><span style="--c:${a.card}"><img class="in" src="${worn(a)}" alt="" loading="lazy"><img class="cur l" src="img/curtain-${a.id}.webp" alt=""><img class="cur r" src="img/curtain-${a.id}.webp" alt=""><em>From ${rupees(low)}</em></span></span>`
$('.arches').innerHTML = COLLECTIONS.map(c => { const two = WORN.filter(s => s.in === c.id); return `<button class="arch" data-coll="${c.id}">${win(two[0], Math.min(...two.map(s => s.price)))}${c.name}<small>${c.line}</small></button>` }).join('')
$('.swatches').innerHTML = SAREES.map((s, i) => `<button class="sw" data-i="${i}" aria-label="${s.name}" aria-pressed="${!i}" style="background-image:url(img/sw-${s.id}.webp)"></button>`).join('')
const hook = '<svg viewBox="0 0 200 78" fill="none"><path d="M100 40V27c0-7 13-8 13-17a12 12 0 0 0-24-2" stroke="#8d8388" stroke-width="4" stroke-linecap="round"/><path d="M14 72 Q60 40 100 38 Q140 40 186 72" stroke="#7a431f" stroke-width="13" stroke-linecap="round"/><path d="M16 69 Q60 37 100 35 Q140 37 184 69" stroke="#b77643" stroke-width="3" stroke-linecap="round"/></svg>'
$('.rack').insertAdjacentHTML('beforeend', `<div class="line2" style="display:flex">${SAREES.map(s => `<button class="hang" data-id="${s.id}" data-in="${s.in}"><span class="sway">${hook}<span class="fold"><img src="${pic(s)}" alt="" width="340" height="560" loading="lazy"></span></span><span class="tag">${s.name}<small>${rupees(s.price)}</small></span></button>`).join('')}</div>`)
$('#rail .chips').innerHTML = [{ id: '', name: 'All' }, ...COLLECTIONS].map(c => `<button data-f="${c.id}" aria-pressed="${!c.id}">${c.name}</button>`).join('')
const radios = (id, name, list, dot, on) => $(id).insertAdjacentHTML('beforeend', Object.keys(list).map((k, i) => `<label title="${k}"><input type="radio" name="${name}" value="${k}" ${i === on ? 'checked' : ''} aria-label="${k}">${dot ? `<i style="background:${list[k]}"></i>` : `<b>${k}</b>`}</label>`).join(''))
radios('#fBody', 'body', BODIES, true, 1); radios('#fBorder', 'border', BORDERS, true, 1); radios('#fMotif', 'motif', MOTIFS, false, 0)
$('#ticker p').textContent = `✦ Try the look: fourteen women, head to toe ✦ Weave your own on the loom ✦ Order on WhatsApp ✦ ${SHOP.name} `.repeat(6)

/* ---------- live silk ---------- */
const make = (id, o) => new Silk($(id), o)
const home = make('#silkHome', { fold: 11, seed: .4, maxWidth: 1400 }), foot = make('#silkFoot', { fold: 13, seed: .9, maxWidth: 1400 }), loom = make('#silkLoom', { mode: 2, maxWidth: 900 })
const silks = [home, foot, loom]
const cloth = s => ({ ...s.weave, motif: s.design })
let heroNow = SAREES[0]
home.set(cloth(heroNow)); foot.set(byId.emerald.weave, { ...byId.maroon.weave, body: '#6d0a1e', motif: 0, border: '#4b0614', borderW: .16 })

function wipe(silk, next, dur = 1.7, end = () => {}) {
  if (silk.tw) { silk.tw.kill(); silk.set(silk.b) }
  silk.set(silk.a, next); silk.wipe = 0; silk.dirty = 1
  const done = () => { silk.set(next); silk.wipe = 0; silk.tw = null; silk.dirty = 1; end() }
  if (still) return done(), silk.draw()
  silk.tw = gsap.to(silk, { wipe: 1, duration: dur, ease: 'power2.inOut', onUpdate: () => silk.dirty = 1, onComplete: done })
}

/* ---------- hero: one fold, two silks ---------- */
const girlA = $('.girl.a'), girlB = $('.girl.b'), stage = $('#stage')
girlA.src = worn(heroNow)
function show(s) {
  heroNow = s
  $('#heroLook').hidden = !!s.drape
  $$('.sw').forEach(b => b.setAttribute('aria-pressed', SAREES[+b.dataset.i] === s))
  $('.silkname').textContent = `${s.name}, ${rupees(s.price)}`
}
show(heroNow)
async function dress(i) {
  const s = SAREES[i]
  if (s === heroNow) return
  show(s)
  const ready = new Image(); ready.src = worn(s); await ready.decode().catch(() => {})
  if (s !== heroNow) return // another one was picked meanwhile
  if (still) { girlA.src = worn(s); home.set(cloth(s)); home.draw(); return }
  if (girlB.dataset.on) girlA.src = girlB.src
  girlB.src = ready.src; girlB.dataset.on = 1
  girlB.style.clipPath = 'inset(0 100% 0 0)'; girlB.style.visibility = 'visible'
  wipe(home, cloth(s), 1.5, () => { girlA.src = worn(s); girlA.decode().catch(() => {}).then(() => { if (s === heroNow) { girlB.style.visibility = 'hidden'; delete girlB.dataset.on } }) })
}
// same edge as the fold in the silk shader
function girlEdge() {
  const asp = home.canvas.width / home.canvas.height, ln = home.wipe * (asp + .5) - .25, t = home.time, box = girlB.getBoundingClientRect(), all = stage.getBoundingClientRect(), pts = []
  for (let i = 0; i <= 20; i++) { const y = i / 20, py = 1 - (box.top - all.top + y * box.height) / all.height
    const x = (ln - .07 * Math.sin(py * 5 + t * .8) - .03 * Math.sin(py * 13 - t)) / asp * all.width - (box.left - all.left)
    pts.push(`${x.toFixed(1)}px ${(y * 100).toFixed(1)}%`) }
  girlB.style.clipPath = `polygon(0% 0%,${pts.join()},0% 100%)`
}
let auto
{
  let wait; const box = $('.swatches'), at = e => { clearTimeout(wait); const b = e.target.closest('[data-i]'); return b ? +b.dataset.i : -1 }
  const touched = () => clearInterval(auto)
  box.onclick = e => { const i = at(e); if (i >= 0) { touched(); dress(i) } }
  box.onpointerover = e => { if (e.pointerType !== 'mouse') return; const i = at(e); if (i >= 0) wait = setTimeout(() => { touched(); dress(i) }, 140) }
  box.onpointerleave = () => clearTimeout(wait)
}
addEventListener('load', () => SAREES.forEach(s => { new Image().src = worn(s) }))
$('#heroAdd').onclick = () => add(heroNow.id)

/* ---------- sizes and the frame loop ---------- */
function sizeSilks() {
  for (const s of silks) { const c = s.canvas; if (c.offsetWidth && s.size(c.offsetWidth, c.offsetHeight)) s.dirty = 1 }
  document.fonts.load('80px Rozha').then(() => { foot.text((g, w, h) => {
    let f = h * .6; g.font = `${f}px Rozha`; f = Math.min(f, f * w * .84 / g.measureText(SHOP.name).width)
    g.font = `${f}px Rozha`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(SHOP.name, w / 2, h * .42) }); foot.dirty = 1; if (still) foot.draw() })
}
let slow = 0
function tick(t, dt) {
  if (home.live) { home.time = t; home.draw(); if (home.tw) girlEdge() }
  if (foot.live) { foot.time = t; foot.draw() }
  if (loom.live && loom.dirty) { loom.draw(); loom.dirty = 0 }
  if (dt > 26 && dt < 200) slow++; else slow = Math.max(0, slow - .5) // drop silk resolution on slow devices
  if (slow > 45) { slow = 0; for (const s of silks) s.maxWidth = Math.max(420, s.maxWidth * .7); sizeSilks() }
}

/* ---------- opening: the label is stitched, then the silk is uncovered ---------- */
function story() {
  const says = SplitText.create('.say', { type: 'words,chars', tag: 'div', wordsClass: 'w' })
  const inT = gsap.timeline({ paused: true })
    .from('#silkHome', { yPercent: -100, duration: 1.3, ease: 'power3.out' }, 0)
    .from('.girl.a', { yPercent: 10, opacity: 0, duration: 1.3, ease: 'expo.out', clearProps: 'all' }, .25)
    .from(says.chars, { yPercent: 115, rotationX: -80, opacity: 0, stagger: .035, duration: 1, ease: 'power4.out' }, .45)
    .from('.sw', { scale: 0, rotation: -120, stagger: .03, duration: .6, ease: 'back.out(1.6)', clearProps: 'transform' }, .8)
    // until someone touches it, the hero shows its silks by itself
    .call(() => { let i = 0; auto = setInterval(() => { if (!home.live || scrollY > 80) return; if (++i >= SAREES.length) clearInterval(auto); dress(i % SAREES.length) }, 3800) })
  if (scrollY >= 40) inT.progress(1)
  const name = SplitText.create('#loader .mark', { type: 'chars', tag: 'div' })
  gsap.timeline({ onComplete: () => $('#loader').remove() })
    .from('#loader .cloth', { scaleX: 0, transformOrigin: '50% 50%', duration: .6, ease: 'back.out(1.5)' }, 0)
    .from('#loader .stitch', { attr: { 'stroke-dashoffset': 300 }, opacity: 0, duration: 1, ease: 'power2.out' }, .35)
    .from(name.chars, { y: -60, scaleY: 2.4, opacity: 0, stagger: .06, duration: .7, ease: 'back.out(2)' }, .4)
    .call(() => inT.play(), null, 1.6)
    .to('#loader', { yPercent: 100, duration: .7, ease: 'power3.in' }, 1.6)
  gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: stage, start: 'top top', end: 'bottom top', scrub: .6 } })
    .to('.girls', { scale: 1.12 }, 0).to('.say.l', { xPercent: -60 }, 0).to('.say.r', { xPercent: 60 }, 0)
}

/* ---------- arches: the curtain gathers, the arch grows ---------- */
function windows() {
  const all = [], sec = $('#collections')
  $$('.arch').forEach(el => {
    const [l, r] = $$('.cur', el), girl = $('.in', el), st = { h: 0 }
    const draw = () => { const v = st.h, k = 1 - v * .78
      l.style.transform = `scaleX(${k}) skewX(${v * 5}deg)`; r.style.transform = `scaleX(${k}) skewX(${v * -5}deg)`; girl.style.transform = `translateY(${(1 - v) * 4}%) scale(${1 + v * .05})` }
    const o = { el, open: false, hand(on) { if (on) all.forEach(w => w !== o && w.open && w.hand(false)); o.open = on; el.classList.toggle('open', on)
      if (on) sec.style.backgroundColor = `color-mix(in srgb, ${$('.win>span', el).style.getPropertyValue('--c')} 30%, #f7f4f6)`
      else if (!all.some(w => w.open)) sec.style.backgroundColor = ''
      gsap.to(st, { h: on ? 1 : 0, duration: still ? 0 : on ? .95 : 1.1, ease: on ? 'power3.out' : 'power2.inOut', onUpdate: draw, overwrite: 'auto' }) } }
    all.push(o); draw()
    el.addEventListener('pointerenter', e => e.pointerType === 'mouse' && (idle = 0, o.hand(true)))
    el.addEventListener('focus', () => el.matches(':focus-visible') && o.hand(true))
    // first tap opens the curtain, the next one (or a mouse click) goes to those sarees
    el.onclick = e => { if (e.pointerType === 'touch' && !o.open) { idle = 0; return o.hand(true) } filter(el.dataset.coll); go('#rail') }
  })
  // left alone, they open one after another
  let idle = 2, n = 0, seen = false
  new IntersectionObserver(([e]) => seen = e.isIntersecting, { threshold: .4 }).observe(sec)
  sec.addEventListener('pointermove', () => idle = 0)
  if (!still) setInterval(() => { if (seen && ++idle > 2) all[n++ % all.length].hand(true) }, 1800)
}

/* ---------- the rail: hangers swing with real speed ---------- */
const rack = $('.rack'), hangs = $$('.hang').map((el, i) => ({ el, sw: $('.sway', el), a: 0, v: 0, k: .012 + (i * 7 % 5) * .0016 }))
let filter
function rail() {
  const line = $('.line2'); let last = 0, live = false
  const kick = f => hangs.forEach(h => h.v += f * (.7 + Math.random() * .6))
  filter = id => {
    $$('#rail .chips button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === id))
    const state = Flip.getState(hangs.map(h => h.el))
    hangs.forEach(h => h.el.style.display = !id || h.el.dataset.in === id ? '' : 'none')
    rack.scrollLeft = 0
    if (still) return
    kick(1.6)
    Flip.from(state, { duration: .9, ease: 'power3.inOut', stagger: .03,
      onEnter: e => gsap.fromTo(e, { x: innerWidth * .6 }, { x: 0, duration: 1, stagger: .05, ease: 'power3.out' }) })
  }
  $('#rail .chips').onclick = e => { const b = e.target.closest('button'); if (b) filter(b.dataset.f) }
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

/* ---------- menu: a gold pill marks where you are; it leaves on the way down ---------- */
function menu() {
  const nav = $('#nav'), pill = $('.pill'), links = $$('#nav nav a')
  let last = scrollY, here
  const move = a => { pill.style.width = a ? a.offsetWidth + 'px' : 0; if (a) pill.style.transform = `translateX(${a.offsetLeft}px)`; links.forEach(x => x.classList.toggle('on', x === a)) }
  const spy = () => { const mid = innerHeight / 2; here = links.find(a => { const r = $(a.hash).getBoundingClientRect(), box = $(a.hash).closest('.pin-spacer')?.getBoundingClientRect() || r; return box.top < mid && box.bottom > mid }); move(here) }
  addEventListener('scroll', () => { const d = scrollY - last; if (Math.abs(d) > 6) { nav.classList.toggle('away', d > 0 && scrollY > innerHeight * .6); last = scrollY } spy() }, { passive: true })
  links.forEach(a => a.onpointerenter = () => move(a)); $('#nav nav').onpointerleave = () => move(here); spy()
}

/* ---------- pointer: cursor, magnets, the silk gives way ---------- */
function pointer() {
  const cur = $('#cursor'), cx = gsap.quickTo(cur, 'x', { duration: .35, ease: 'power3' }), cy = gsap.quickTo(cur, 'y', { duration: .35, ease: 'power3' })
  let seen = false
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return
    if (!seen) { seen = true; document.documentElement.classList.add('finecursor'); gsap.set(cur, { x: e.clientX, y: e.clientY }) }
    cur.classList.toggle('on', !!e.target.closest?.('button,a,label,input')); cx(e.clientX); cy(e.clientY)
    const r = stage.getBoundingClientRect(), a = r.width / r.height
    home.ptr = [(e.clientX - r.x) / r.width * a, 1 - (e.clientY - r.y) / r.height, 1]
  }, { passive: true })
}

/* ---------- start: sections are set up in page order, because two of them are pinned ---------- */
sizeSilks()
if (still) { home.time = 3; home.draw() } else story()
windows()
const look = initLook(still)
initEndless(still); initForever(still); rail(); initBridal(still); loomSection()
$('#heroLook').onclick = () => look.open(SAREES.indexOf(heroNow))
if (still) { loom.draw(); foot.wipe = 1; foot.draw() } else {
  gsap.fromTo(foot, { wipe: 0 }, { wipe: 1, ease: 'none', scrollTrigger: { trigger: '#silkFoot', start: 'top 80%', end: 'bottom bottom', scrub: 1 } })
  for (const s of silks) new IntersectionObserver(([e]) => { s.live = e.isIntersecting; s.dirty = 1 }).observe(s.canvas)
  gsap.ticker.add((t, dt) => tick(t, dt))
  if (mouse) pointer()
}
menu()
let rT; addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { sizeSilks(); if (still) silks.forEach(s => s.draw()) }, 200) })
addEventListener('load', () => ScrollTrigger.refresh())
