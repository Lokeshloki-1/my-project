// Try the look: a line of women you scroll through; each piece of her look, shown where she wears it.
import { WORN as SAREES, PIECES, rupees, lookPrice } from './catalogue.js'
import { $, $$, pic, worn, add } from './shop.js'

export function initLook(still) {
  const sec = $('#look'), floor = $('.floor'), line = $('.line'), box = $('.pieces'), spot = $('.spot'), N = SAREES.length
  line.innerHTML = SAREES.map((s, i) => `<button class="who" data-i="${i}" aria-label="${s.name}"><img src="img/soft-${s.id}.webp" alt="" loading="lazy"><img src="${worn(s)}" alt="" loading="lazy"></button>`).join('')
  const women = $$('.who', line)
  // where a woman goes, by how many places she is from the middle: aside, size, softness, strength
  const PLACE = [[0, 1, 0, 1], [.22, .8, .5, 1], [.35, .66, 1, .85], [.44, .56, 1, .35], [.5, .5, 1, 0]]
  let turn = 0, mid = -1, on = null, pinned = false, W = 0, H = 0, st

  function draw() {
    W = floor.clientWidth; H = floor.clientHeight
    women.forEach((el, i) => {
      const d = i - turn, a = Math.min(4, Math.abs(d)), k = Math.min(3, Math.floor(a)), f = a - k
      const [x, size, soft, op] = PLACE[k].map((v, n) => v + (PLACE[k + 1][n] - v) * f)
      el.style.visibility = op > .01 ? 'visible' : 'hidden'
      if (op <= .01) return
      el.style.zIndex = 20 - Math.round(a * 4)
      el.style.opacity = op
      el.style.transform = `translate3d(${Math.sign(d) * x * W * 1.05 - el.offsetWidth / 2}px,0,0) scale(${size})`
      el.firstChild.style.opacity = soft; el.lastChild.style.opacity = 1 - soft
    })
    const m = Math.round(turn)
    if (m !== mid) show(m)
  }
  function show(m) {
    mid = m; unzoom(true)
    const s = SAREES[m]
    women.forEach((el, i) => el.classList.toggle('mid', i === m))
    box.innerHTML = PIECES.map(p => `<button class="piece" data-k="${p.k}" aria-pressed="false"><img src="${p.k === 'saree' ? pic(s) : `img/piece-${s.id}-${p.k}.webp`}" alt=""><span>${p.name}<i>${rupees(p.price || s.price)}</i></span></button>`).join('')
    $('.lname').textContent = s.name; $('.lcount').textContent = `${m + 1} of ${N}`
    $('.lprice b').textContent = rupees(lookPrice(s))
    $('.lprice s').textContent = rupees(s.price + PIECES.reduce((t, p) => t + (p.price || 0), 0))
    if (!still) gsap.fromTo('.piece', { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: .4, stagger: .05, clearProps: 'all', overwrite: true })
  }

  // glide in until the place where she wears it sits in the middle of the floor
  function zoom(k) {
    const s = SAREES[mid], p = PIECES.find(x => x.k === k), el = women[mid]
    if (turn !== mid) { gsap.killTweensOf(o); o.t = turn = mid; draw() } // she must be in the middle before the view moves in
    on = k; sec.classList.add('close')
    $$('.piece').forEach(b => { b.classList.toggle('on', b.dataset.k === k); b.setAttribute('aria-pressed', b.dataset.k === k) })
    const [px, py] = p.n === undefined ? [512, 768] : s.at[p.n], w = el.offsetWidth, h = el.offsetHeight
    const X = W / 2 - w / 2 + px / 1024 * w, Y = H - h + py / 1536 * h
    const cx = W / 2, cy = p.n === undefined ? Y : H * .5
    line.style.transform = `translate(${cx - p.zoom * X}px,${cy - p.zoom * Y}px) scale(${p.zoom})`
    spot.style.left = cx + 'px'; spot.style.top = cy + 'px'; spot.style.display = p.n === undefined ? 'none' : ''
  }
  function unzoom(now) {
    on = null; pinned = false; sec.classList.remove('close')
    $$('.piece').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-pressed', false) })
    if (now) line.style.transition = 'none'
    line.style.transform = ''
    if (now) { line.offsetWidth; line.style.transition = '' }
  }
  let wait
  box.addEventListener('click', e => { const b = e.target.closest('.piece'); if (!b) return; clearTimeout(wait)
    if (pinned && on === b.dataset.k) return unzoom(); zoom(b.dataset.k); pinned = true })
  box.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const b = e.target.closest('.piece'); clearTimeout(wait); if (b && !pinned && on !== b.dataset.k) wait = setTimeout(zoom, 120, b.dataset.k) })
  box.addEventListener('pointerleave', e => { if (e.pointerType !== 'mouse') return; clearTimeout(wait); if (!pinned) wait = setTimeout(unzoom, 250) })
  floor.addEventListener('click', e => { if (on) return unzoom(); const w = e.target.closest('.who'); if (w) to(+w.dataset.i) })
  addEventListener('keydown', e => e.key === 'Escape' && on && unzoom())

  // turning the line: scrolling does it; arrows and clicks move the scroll to that woman
  const o = { t: 0 }
  function to(i, jump) {
    i = gsap.utils.clamp(0, N - 1, i)
    if (st) return scrollTo({ top: st.start + (st.end - st.start) * i / (N - 1), behavior: jump ? 'auto' : 'smooth' })
    gsap.to(o, { t: i, duration: still ? 0 : .7, ease: 'power2.inOut', onUpdate: () => { turn = o.t; draw() } })
  }
  $('.turn').onclick = e => { const b = e.target.closest('[data-go]'); if (b) to(mid + +b.dataset.go) }
  $('#addLook').onclick = () => add('look:' + SAREES[mid].id)
  if (!still) st = ScrollTrigger.create({ trigger: sec, start: 'top top', end: () => '+=' + innerHeight * N * .32, pin: true, snap: { snapTo: 1 / (N - 1), duration: .35, delay: .15, ease: 'power1.inOut' }, invalidateOnRefresh: true,
    onUpdate: self => gsap.to(o, { t: self.progress * (N - 1), duration: .5, ease: 'power2.out', overwrite: true, onUpdate: () => { turn = o.t; draw() } }) })
  draw()
  new ResizeObserver(() => { unzoom(true); draw() }).observe(floor)
  return { open(i) { if (st) { scrollTo(0, st.start + (st.end - st.start) * i / (N - 1)); o.t = turn = i; draw() } else { sec.scrollIntoView(); to(i) } } }
}
