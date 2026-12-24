// The endless saree, the arc of all sarees and the bridal lamps.
import { COLLECTIONS, SAREES, byId, rupees } from './catalogue.js'
import { $, $$, worn, add, openDetail } from './shop.js'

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
  const sec = $('#endless'), cv = $('#ribbon'), g = cv.getContext('2d'), CW = 560, SH = 760, N = SAREES.length, len = CW * N
  const strip = document.createElement('canvas'); strip.width = len; strip.height = SH
  const s = strip.getContext('2d')
  const border = y => {
    const gold = s.createLinearGradient(0, y, 0, y + 70); gold.addColorStop(0, '#8d6420'); gold.addColorStop(.45, '#f3d38a'); gold.addColorStop(1, '#a3742a')
    s.fillStyle = gold; s.fillRect(0, y, len, 70); s.fillStyle = '#6d0a1e'
    for (let x = 0; x < len; x += 40) { s.beginPath(); s.moveTo(x, y + 58); s.lineTo(x + 20, y + 24); s.lineTo(x + 40, y + 58); s.fill(); s.beginPath(); s.arc(x + 20, y + 13, 5, 0, 7); s.fill() }
  }
  const silk = s.createLinearGradient(0, 0, 0, SH); silk.addColorStop(0, '#7d0a22'); silk.addColorStop(.5, '#a01430'); silk.addColorStop(1, '#5e0a1c')
  s.fillStyle = silk; s.fillRect(0, 0, len, SH); border(0); border(SH - 70)
  s.fillStyle = '#e0ac4c'
  for (let x = 40; x < len; x += 80) for (let y = 130; y < SH - 100; y += 110) { s.save(); s.translate(x + (y % 220 ? 40 : 0), y); s.rotate(Math.PI / 4); s.fillRect(-6, -6, 12, 12); s.restore() }
  SAREES.forEach((x, i) => {
    const px = i * CW + 80, py = 100, w = 400, h = 560
    s.fillStyle = '#f3d38a'; s.fillRect(px - 10, py - 10, w + 20, h + 20)
    const bg = s.createRadialGradient(px + w / 2, py + 200, 40, px + w / 2, py + 280, 420); bg.addColorStop(0, '#fff3'); bg.addColorStop(1, '#0007')
    s.fillStyle = x.card; s.fillRect(px, py, w, h); s.fillStyle = bg; s.fillRect(px, py, w, h)
    const im = new Image(); im.onload = () => { s.save(); s.beginPath(); s.rect(px, py, w, h); s.clip(); s.drawImage(im, px - 30, py + 14, 460, 690); s.restore(); last = null }; im.dataset.src = worn(x); strip.imgs ||= []; strip.imgs.push(im)
  })
  // the photographs load when the section is near
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { strip.imgs.forEach(i => i.src = i.dataset.src); o.disconnect() } }, { rootMargin: '900px' }).observe(sec)

  // scrolling pulls the saree through; drag and the arrows scroll the page too
  let man = 0, at = 0, last = null, now = -1, W = 0, H = 0
  const size = () => { const d = Math.min(1.5, devicePixelRatio); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); last = null }
  const st = still ? null : ScrollTrigger.create({ trigger: sec, start: 'top top', end: () => '+=' + innerHeight * 3, pin: true, invalidateOnRefresh: true })
  const smooth = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v) }
  function draw() {
    g.clearRect(0, 0, W, H)
    const phase = at / 420, H0 = Math.min(H * .56, W * 1.05), cols = []
    for (let x = 0; x < W; x += 3) {
      const t = x / W - .5, end = smooth((Math.abs(t) - .27) / .23), turn = Math.cos(end * (t < 0 ? 2.5 : 2.2))
      const swell = 1 + .1 * Math.sin(t * 7 + phase) - .14 * end
      const h = Math.max(H0 * .05, H0 * swell * Math.abs(turn))
      const y = H * .53 - t * H * .13 + Math.sin(t * 6.5 + phase) * H * .055 + Math.sin(x / 34 - phase * 3) * 3 + end * end * (t < 0 ? 1 : -1) * H * .1
      cols.push({ x, t, end, turn, h, y, du: 3 * SH / Math.max(h, H0 * .45) })
    }
    let mid = 0; for (const c of cols) { if (c.x >= W / 2) break; mid += c.du }
    let u = at - mid
    for (const c of cols) {
      const { x, h, y, turn, du, end } = c, top = y - h / 2
      const src = ((u % len) + len) % len, w = Math.min(du, len - src)
      if (turn < 0) { g.save(); g.translate(0, 2 * y); g.scale(1, -1) } // the back of the cloth
      g.drawImage(strip, src, 0, w, SH, x, top, 3.7, h)
      if (turn < 0) g.restore()
      const fold = Math.sin(x / 34 - phase * 3 + 1.2), dark = Math.max(0, fold) * .2 + end * .45 + (turn < 0 ? .3 : 0)
      g.fillStyle = `rgba(20,2,6,${Math.min(.82, dark)})`; g.fillRect(x, top, 3, h)
      if (fold < 0) { g.fillStyle = `rgba(255,224,160,${-fold * .09})`; g.fillRect(x, top, 3, h) }
      u += du
    }
    const pick = Math.floor((((at % len) + len) % len) / CW)
    if (pick !== now) { now = pick; const x = SAREES[pick]; $('.now h3').textContent = x.name; $('.now p').textContent = rupees(x.price); if (!still) gsap.fromTo('.now', { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: .4, overwrite: true }) }
  }
  size(); new ResizeObserver(size).observe(cv)
  const span = CW * (N - 1), perPx = () => st ? (st.end - st.start) / span : 0
  drag(cv, d => st ? scrollBy(0, -d * 2.4 * perPx()) : (man -= d * 2.4))
  $('#endless .arrows').onclick = e => { const b = e.target.closest('[data-go]'); if (!b) return
    if (!st) return man += b.dataset.go * CW
    scrollTo({ top: st.start + Math.max(0, Math.min(N - 1, now + +b.dataset.go)) * CW * perPx(), behavior: 'smooth' }) }
  $('#endAdd').onclick = () => add(SAREES[now].id)
  whileSeen(sec, (t, dt) => {
    const goal = CW / 2 + (st ? st.progress * span : man)
    at = last === null || still ? goal : at + (goal - at) * Math.min(1, dt / 130)
    if (last === null || Math.abs(at - last) > .4) { draw(); last = at }
  })
}

/* ---------- every saree, on the rim of a great wheel ---------- */
export function initForever(still) {
  const arc = $('.arc')
  arc.innerHTML = SAREES.map(s => `<button class="fcard" data-id="${s.id}" style="--c:${s.card}"><img src="${worn(s)}" alt="" loading="lazy" draggable="false"><span>${s.name}<small>${rupees(s.price)}</small></span></button>`).join('')
  const cards = $$('.fcard'), colour = $('.chips.colour'), cost = $('.chips.cost')
  const COST = [['', 'Any price', () => true], ['low', 'Under ₹25,000', s => s.price < 25000], ['high', '₹25,000 and up', s => s.price >= 25000]]
  colour.innerHTML = [{ id: '', name: 'All colours' }, ...COLLECTIONS].map(c => `<button data-f="${c.id}" aria-pressed="${!c.id}">${c.name}</button>`).join('')
  cost.innerHTML = COST.map(([id, name]) => `<button data-f="${id}" aria-pressed="${!id}">${name}</button>`).join('')
  let fc = '', fp = '', list = SAREES, at = 2
  const match = (s, c, p) => (!c || s.in === c) && COST.find(x => x[0] === p)[2](s)
  function draw() {
    const n = list.length, wide = cards[0].offsetWidth * 1.14
    cards.forEach(el => {
      const i = list.indexOf(byId[el.dataset.id])
      let d = i - at; d = ((d % n) + n + n / 2) % n - n / 2
      const shown = i >= 0 && Math.abs(d) < 4
      el.style.visibility = shown ? 'visible' : 'hidden'; el.style.opacity = shown ? 1 : 0; el.tabIndex = shown ? 0 : -1
      if (shown) { el.style.transform = `translate(${d * wide}px,${d * d * 14}px) rotate(${d * 5}deg) scale(${Math.abs(d) < .5 ? 1.05 : .94})`; el.style.zIndex = 20 - Math.round(Math.abs(d) * 4) }
    })
  }
  function filter() {
    list = SAREES.filter(s => match(s, fc, fp)); at = Math.floor((list.length - 1) / 2)
    $$('button', colour).forEach(b => { b.setAttribute('aria-pressed', b.dataset.f === fc); b.disabled = !SAREES.some(s => match(s, b.dataset.f, fp)) })
    $$('button', cost).forEach(b => { b.setAttribute('aria-pressed', b.dataset.f === fp); b.disabled = !SAREES.some(s => match(s, fc, b.dataset.f)) })
    draw()
  }
  colour.onclick = e => { const b = e.target.closest('button'); if (b) { fc = b.dataset.f; filter() } }
  cost.onclick = e => { const b = e.target.closest('button'); if (b) { fp = b.dataset.f; filter() } }
  const move = k => { at = Math.round(at) + k; draw() }
  $('#forever .arrows').onclick = e => { const b = e.target.closest('[data-go]'); if (b) move(+b.dataset.go) }
  arc.onkeydown = e => { if (e.key === 'ArrowLeft') move(-1); if (e.key === 'ArrowRight') move(1) }
  const dragged = drag(arc, d => { at -= d / (cards[0].offsetWidth * 1.14); cards.forEach(c => c.style.transition = 'none'); draw() }, () => { cards.forEach(c => c.style.transition = ''); move(0) })
  arc.onclick = e => { const c = e.target.closest('.fcard'); if (c && !dragged()) openDetail(c.dataset.id, c, still) }
  filter(); new ResizeObserver(draw).observe(arc)
}

/* ---------- seven lamps: touch one and its bride steps out ---------- */
export function initBridal(still) {
  const sec = $('#bridal'), BRIDES = ['maroon', 'magenta', 'wine', 'violet', 'bottle', 'emerald', 'navy'].map(i => byId[i])
  // marigold arch
  let dots = ''
  const flower = (x, y, i) => dots += `<circle cx="${x}" cy="${y}" r="${11 + i % 3}" fill="${['#ff9f1c', '#ffbf2e', '#f2780c'][i % 3]}"/><circle cx="${x}" cy="${y}" r="4" fill="#ffd76a"/>`
  for (let i = 0; i <= 18; i++) { flower(20, 520 - i * 18, i); flower(380, 520 - i * 18, i + 1) }
  for (let i = 0; i <= 36; i++) { const a = Math.PI * (1 - i / 36); flower(200 + Math.cos(a) * 180, 196 - Math.sin(a) * 180, i) }
  $('.garland').innerHTML = dots
  const lamp = '<svg viewBox="0 0 80 110" fill="#c9932f"><ellipse cx="40" cy="14" rx="30" ry="9" fill="#f0c56a"/><path d="M14 16q26 20 52 0l-14 14H28z"/><rect x="35" y="28" width="10" height="56"/><circle cx="40" cy="46" r="10"/><path d="M28 84h24l18 22H10z"/></svg>'
  const lamps = $('.lamps')
  lamps.innerHTML = BRIDES.map((s, i) => `<button class="lamp" data-i="${i}" aria-label="Light the lamp for ${s.name}" aria-pressed="false"><i></i>${lamp}</button>`).join('')
  let now = null
  const count = () => $('.lit').textContent = `${$$('.lamp.on').length} of ${BRIDES.length} lamps lit`
  function light(b) {
    const s = BRIDES[+b.dataset.i], img = $('.bride')
    b.classList.add('on'); b.setAttribute('aria-pressed', true); count()
    if (now === s) return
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
