// The endless saree, the arc of all sarees and the bridal lamps.
import { COLLECTIONS, SAREES, byId, rupees } from './catalogue.js'
import { $, $$, worn, add, openDetail } from './shop.js'
import { makeRibbon } from './ribbon.js'
import { paintGarland } from './garland.js'

// run a frame only while the section is on screen
const whileSeen = (el, frame) => { let on = false; new IntersectionObserver(([e]) => on = e.isIntersecting).observe(el); gsap.ticker.add((t, dt) => on && frame(t, dt)) }
const drag = (el, move, end) => {
  let x = null, far = 0
  el.addEventListener('pointerdown', e => { x = e.clientX; far = 0 })
  addEventListener('pointermove', e => { if (x === null) return; const d = e.clientX - x; x = e.clientX; far += Math.abs(d); move(d) })
  const up = () => { if (x !== null) { x = null; end?.() } }
  addEventListener('pointerup', up); addEventListener('pointercancel', up)
  return () => far > 8 // was that a drag, not a click?
}

/* ---------- one saree without an end, with photographs woven into it ---------- */
export function initEndless(still) {
  const sec = $('#endless'), cv = $('#ribbon'), CW = 560, SH = 760, N = SAREES.length
  const cloth = makeRibbon(cv)
  if (!cloth) return void (sec.hidden = true)
  let last = null
  const panels = SAREES.map((x, i) => { const c = document.createElement('canvas'); c.width = CW; c.height = SH; paintPanel(c.getContext('2d'), CW, SH, x); cloth.set(i, c); return c })
  // the photographs load when the section is near
  new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect()
    SAREES.forEach((x, i) => { const im = new Image(); im.onload = () => { paintPanel(panels[i].getContext('2d'), CW, SH, x, im); cloth.set(i, panels[i]); last = null }; im.src = worn(x) }) }, { rootMargin: '900px' }).observe(sec)

  // scrolling pulls the saree through; drag and the arrows scroll the page too
  let man = 0, at = 0, now = -1
  const size = () => { const d = Math.min(1.5, devicePixelRatio); cv.width = cv.clientWidth * d; cv.height = cv.clientHeight * d; last = null }
  const st = still ? null : ScrollTrigger.create({ trigger: sec, start: 'top top', end: () => '+=' + innerHeight * 3, pin: true, invalidateOnRefresh: true })
  function draw() {
    cloth.draw(at, CW / SH)
    const pick = ((Math.round(at) % N) + N) % N
    if (pick === now) return
    now = pick; const x = SAREES[pick]
    $('.now .kind').textContent = COLLECTIONS.find(c => c.id === x.in).name; $('.now h3').textContent = x.name; $('.now .note').textContent = x.note; $('.now .price').textContent = rupees(x.price)
    $('.turns output').textContent = `${pick + 1} of ${N}`
    if (!still) gsap.fromTo('.now>:not(button)', { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: .45, stagger: .05, overwrite: true })
  }
  size(); new ResizeObserver(size).observe(cv)
  const span = N - 1, perPx = () => (st.end - st.start) / span
  drag(cv, d => { const u = d / (cv.clientHeight * .46); st ? scrollBy(0, -u * perPx()) : (man -= u) })
  $('#endless .turns').onclick = e => { const b = e.target.closest('[data-go]'); if (!b) return
    if (!st) return man += +b.dataset.go
    scrollTo({ top: st.start + Math.max(0, Math.min(span, now + +b.dataset.go)) * perPx(), behavior: 'smooth' }) }
  $('#endAdd').onclick = () => add(SAREES[now].id)
  whileSeen(sec, (t, dt) => {
    const goal = st ? st.progress * span : man
    at = last === null || still ? goal : at + (goal - at) * Math.min(1, dt / 130)
    if (last === null || Math.abs(at - last) > .0005) { draw(); last = at }
  })
}

// one length of the saree: a column of mangoes, a framed photograph and a woven border above and below
function paintPanel(g, W, H, saree, photo) {
  const gold = (y0, y1) => { const l = g.createLinearGradient(0, y0, 0, y1); l.addColorStop(0, '#a9782c'); l.addColorStop(.45, '#f6da93'); l.addColorStop(1, '#b98a36'); return l }
  const mango = (x, y, r, turn) => { g.save(); g.translate(x, y); g.rotate(turn); g.beginPath(); g.moveTo(r * .5, -r); g.bezierCurveTo(-r * .9, -r * .9, -r, r, 0, r); g.bezierCurveTo(r, r, r * .9, -r * .1, r * .5, -r); g.fill(); g.restore() }
  const silk = g.createLinearGradient(0, 0, 0, H); silk.addColorStop(0, '#8c0c1e'); silk.addColorStop(.5, '#b3162c'); silk.addColorStop(1, '#7a0a1c')
  g.fillStyle = silk; g.fillRect(0, 0, W, H)
  g.fillStyle = '#ffffff0d'; for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 2)
  for (const y of [0, H - 92]) {
    g.fillStyle = gold(y, y + 92); g.fillRect(0, y, W, 92)
    g.fillStyle = '#7a0a1c'; for (const d of [9, 80]) g.fillRect(0, y + d, W, 3)
    for (let x = 0; x < W; x += 28) {
      g.beginPath(); g.moveTo(x, y + 28); g.lineTo(x + 14, y + 13); g.lineTo(x + 28, y + 28); g.fill()
      g.beginPath(); g.moveTo(x, y + 64); g.lineTo(x + 14, y + 78); g.lineTo(x + 28, y + 64); g.fill()
      mango(x + 14, y + 46, 11, (x / 28) % 2 ? .5 : -.5)
      g.beginPath(); g.arc(x, y + 46, 3.5, 0, 7); g.fill()
    }
  }
  for (let y = 160, i = 0; y < H - 110; y += 112, i++) {
    g.fillStyle = gold(y - 40, y + 40); mango(66, y, 36, i % 2 ? .45 : -.45)
    g.fillStyle = '#9c1226'; mango(66, y + 4, 19, i % 2 ? .45 : -.45)
    g.fillStyle = gold(y - 9, y + 17); g.beginPath(); g.arc(66, y + 8, 7, 0, 7); g.fill(); g.beginPath(); g.arc(66, y + 56, 5, 0, 7); g.fill()
  }
  const x = 140, y = 116, w = W - x - 12, h = H - 232
  g.fillStyle = gold(y - 10, y + h + 10); g.fillRect(x - 10, y - 10, w + 20, h + 20)
  g.fillStyle = '#7a0a1c'; g.fillRect(x - 4, y - 4, w + 8, h + 8)
  g.fillStyle = saree.card; g.fillRect(x, y, w, h)
  const light = g.createRadialGradient(x + w / 2, y + h * .34, 30, x + w / 2, y + h * .5, h * .72); light.addColorStop(0, '#fff6'); light.addColorStop(1, '#0009')
  g.fillStyle = light; g.fillRect(x, y, w, h)
  if (!photo) return
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip()
  const ph = h * 1.08, pw = ph * 1024 / 1536; g.drawImage(photo, x + (w - pw) / 2 - pw * .01, y - ph * .025, pw, ph); g.restore()
}

/* ---------- every saree, on the rim of a great wheel ---------- */
export function initForever(still) {
  const arc = $('.arc')
  const BACK = { maroon: '#e9a81c', blue: '#8a63cf', green: '#1fa394', coral: '#f0b41f', turquoise: '#3c8fdc', purple: '#8a63cf' }
  arc.innerHTML = SAREES.map(s => `<div class="fcard" role="button" data-id="${s.id}" style="--c:${BACK[s.in]};--foot:${s.card}"><i class="art"></i><span class="who"><img src="${worn(s)}" alt="" loading="lazy" draggable="false"></span><span class="foot">${s.name}<small>${rupees(s.price)}</small></span><button class="plus" aria-label="Add ${s.name} to bag">+</button></div>`).join('')
  const cards = $$('.fcard'), colour = $('.chips.colour'), cost = $('#cost')
  const COST = [['', 'Any price', () => true], ['low', 'Under ₹25,000', s => s.price < 25000], ['high', '₹25,000 and up', s => s.price >= 25000]]
  colour.innerHTML = [{ id: '', name: 'All' }, ...COLLECTIONS].map(c => `<button data-f="${c.id}" aria-pressed="${!c.id}">${c.name}</button>`).join('')
  cost.innerHTML = COST.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')
  let fc = '', fp = '', list = SAREES, at = 2
  const match = (s, c, p) => (!c || s.in === c) && COST.find(x => x[0] === p)[2](s)
  function draw() {
    const n = list.length, wide = cards[0].offsetWidth * 1.14
    cards.forEach(el => {
      const i = list.indexOf(byId[el.dataset.id])
      let d = i - at; d = ((d % n) + n + n / 2) % n - n / 2
      const shown = i >= 0 && Math.abs(d) < 4
      el.style.visibility = shown ? 'visible' : 'hidden'; el.style.opacity = shown ? 1 : 0; el.tabIndex = shown ? 0 : -1; el.classList.toggle('mid', Math.abs(d) < .5)
      if (shown) { el.style.transform = `translate(${d * wide}px,${d * d * 16}px) rotate(${d * 5.5}deg) scale(${Math.abs(d) < .5 ? 1.04 : .95})`; el.style.zIndex = 20 - Math.round(Math.abs(d) * 4) }
    })
  }
  function filter() {
    list = SAREES.filter(s => match(s, fc, fp)); at = Math.floor((list.length - 1) / 2)
    $$('button', colour).forEach(b => { b.setAttribute('aria-pressed', b.dataset.f === fc); b.disabled = !SAREES.some(s => match(s, b.dataset.f, fp)) })
    $$('option', cost).forEach(o => o.disabled = !SAREES.some(s => match(s, fc, o.value)))
    draw()
  }
  colour.onclick = e => { const b = e.target.closest('button'); if (b) { fc = b.dataset.f; filter() } }
  cost.onchange = () => { fp = cost.value; filter() }
  const move = k => { at = Math.round(at) + k; draw() }
  $('#forever .arrows').onclick = e => { const b = e.target.closest('[data-go]'); if (b) move(+b.dataset.go) }
  arc.onkeydown = e => { if (e.key === 'ArrowLeft') move(-1); if (e.key === 'ArrowRight') move(1); if (e.key === 'Enter') e.target.closest('.fcard')?.click() }
  const dragged = drag(arc, d => { at -= d / (cards[0].offsetWidth * 1.14); cards.forEach(c => c.style.transition = 'none'); draw() }, () => { cards.forEach(c => c.style.transition = ''); move(0) })
  arc.onclick = e => { const c = e.target.closest('.fcard'); if (!c || dragged()) return; e.target.closest('.plus') ? add(c.dataset.id) : openDetail(c.dataset.id, c, still) }
  // the cards rise in as the section arrives
  if (!still) gsap.from('.fcard>*', { y: 70, opacity: 0, duration: .8, stagger: .012, ease: 'power3.out', clearProps: 'all', scrollTrigger: { trigger: '#forever', start: 'top 65%' } })
  filter(); new ResizeObserver(draw).observe(arc)
}

/* ---------- seven lamps: touch one and its bride steps out ---------- */
export function initBridal(still) {
  const sec = $('#bridal'), BRIDES = ['maroon', 'magenta', 'wine', 'violet', 'bottle', 'emerald', 'navy'].map(i => byId[i])
  paintGarland($('.garland'))
  const lamp = '<svg viewBox="0 0 80 110" fill="#c9932f"><ellipse cx="40" cy="14" rx="30" ry="9" fill="#f0c56a"/><path d="M14 16q26 20 52 0l-14 14H28z"/><rect x="35" y="28" width="10" height="56"/><circle cx="40" cy="46" r="10"/><path d="M28 84h24l18 22H10z"/></svg>'
  const lamps = $('.lamps')
  // each lamp paints the room its own colour, pale and deep by turns: [stripe, groove, panel, pale?]
  const ROOMS = [['#f8e7b8', '#e6c985', '#fdf2d2', true], ['#0b3b2e', '#062419', '#125241'], ['#f8cdd8', '#e8a5b8', '#fde2e9', true], ['#14235c', '#0a1438', '#1e337c'],
    ['#ffd6b8', '#efb08a', '#ffe7d5', true], ['#3d1152', '#260935', '#541a70'], ['#c8e6f5', '#97c8e0', '#e0f2fb', true]]
  lamps.innerHTML = BRIDES.map((s, i) => `<button class="lamp" data-i="${i}" aria-label="Light the lamp for ${s.name}" aria-pressed="false"><i></i>${lamp}</button>`).join('')
  let now = null
  const count = () => $('.lit').textContent = `${$$('.lamp.on').length} of ${BRIDES.length} lamps lit`
  function light(b) {
    const s = BRIDES[+b.dataset.i], img = $('.bride')
    b.classList.add('on'); b.setAttribute('aria-pressed', true); count()
    if (now === s) return
    const [w1, w2, w3, pale] = ROOMS[+b.dataset.i]
    Object.entries({ '--w1': w1, '--w2': w2, '--w3': w3 }).forEach(([k, v]) => sec.style.setProperty(k, v)); sec.classList.toggle('pale', !!pale)
    now = s; img.src = worn(s); img.alt = `A bride wearing the ${s.name} saree`
    sec.classList.remove('has'); sec.offsetWidth; sec.classList.add('has')
    $('.binfo h3').textContent = s.name; $('.binfo p').textContent = rupees(s.price)
  }
  lamps.onclick = e => { const b = e.target.closest('.lamp'); if (b) light(b) }
  $('#bridalAdd').onclick = () => add(now.id)
  // the flame in the visitor's hand
  if (!still) sec.addEventListener('pointermove', e => { const r = sec.getBoundingClientRect(); sec.style.setProperty('--mx', e.clientX - r.x + 'px'); sec.style.setProperty('--my', e.clientY - r.y + 'px') })
  count()
}
