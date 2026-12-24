// Bag, product window, WhatsApp order. No animation timelines here.
import { SHOP, COLLECTIONS, SAREES, byId, rupees, PIECES, lookPrice, PALE } from './catalogue.js'
export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)]
export const pic = s => `img/cloth-${s.id}.webp`
export const worn = s => s.photo // her, wearing it
export const wa = text => `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(text)}`

export const BODIES = { 'Lac red': '#8a0b22', 'Peacock teal': '#04626d', 'Jamun': '#4b1463', 'Turmeric': '#d98a0b', 'Leaf green': '#1c6b3c', 'Onion pink': '#c8748a' }
export const BORDERS = { 'Leaf green': '#0f5b46', 'Magenta': '#8d1046', 'Ink blue': '#17204d', 'Wine': '#5e1021', 'Old gold': '#a8792a' }
export const MOTIFS = { Mango: [1, 21000], Checks: [2, 22500], Coins: [5, 21000], Brocade: [6, 28500], Plain: [0, 17500] }
export const ownWeave = (b, r, m) => ({ body: BODIES[b], second: BODIES[b], border: BORDERS[r], zari: '#d9a441', motif: MOTIFS[m][0], borderW: .17, scale: 1 })

const KEY = 'saree-bag'
let bag = {}
try { bag = JSON.parse(localStorage.getItem(KEY)) || {} } catch {}
const item = k => {
  if (byId[k]) return byId[k]
  const [kind, id, part] = k.split(':'), s = byId[id]
  if (kind === 'pale' && s) return { name: PALE[id], price: s.price, img: `img/bride-${id}.webp` }
  if (kind === 'look' && s) return { name: `Full look: ${s.name}`, price: lookPrice(s), img: `img/cloth-${id}.webp` }
  if (kind === 'piece' && s) { const p = PIECES.find(x => x.k === part); return p && { name: `${p.name} (with ${s.name})`, price: p.price, img: `img/piece-${id}-${part}.webp` } }
  const [, b, r, m] = k.split('|')
  return BODIES[b] && BORDERS[r] && MOTIFS[m] && { name: `Your weave: ${b} body, ${r} border, ${m.toLowerCase()} pattern`, price: MOTIFS[m][1], own: [BODIES[b], BORDERS[r]] }
}
const lines = () => Object.entries(bag).map(([k, n]) => [k, n, item(k)]).filter(l => l[2] && l[1] > 0)

let toastT
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2200) }

export function add(k) { bag[k] = (bag[k] || 0) + 1; drawBag(); toast('Added to bag') }

function drawBag() {
  try { localStorage.setItem(KEY, JSON.stringify(bag)) } catch {}
  const L = lines(), total = L.reduce((t, [, n, s]) => t + n * s.price, 0)
  $('#bagCount').textContent = L.reduce((t, l) => t + l[1], 0)
  $('#bag ul').innerHTML = L.map(([k, n, s]) => `<li>${s.own ? `<i style="background:linear-gradient(${s.own[0]} 70%,#d9a441 70% 74%,${s.own[1]} 74%)"></i>` : `<img src="${s.img || pic(s)}" alt="">`}
    <span>${s.name}<br><b>${rupees(s.price)}</b></span>
    <span class="qty"><button data-k="${k}" data-d="-1" aria-label="One less">−</button><span>${n}</span><button data-k="${k}" data-d="1" aria-label="One more">+</button></span></li>`).join('')
    || '<li class="none">Nothing here yet. Pick a saree from the rail, or weave your own on the loom.</li>'
  $('#bag .total').hidden = !L.length
  $('#bag .total b').textContent = rupees(total)
  $('#bag .total a').href = wa(`Hello ${SHOP.name}, I would like to order:\n${L.map(([, n, s]) => `${n} x ${s.name} (${rupees(s.price)})`).join('\n')}\nTotal: ${rupees(total)}`)
}

let shown
function look(on) { const b = $('.worn'), img = $('.dpic img'); img.src = on ? worn(shown) : pic(shown); img.alt = on ? `A woman wearing the ${shown.name} saree` : `${shown.name} saree cloth`
  $('.dpic').classList.toggle('on', on); gsap.killTweensOf(img); gsap.set(img, { scale: 1, transformOrigin: '50% 50%' }); b.setAttribute('aria-pressed', on); b.textContent = on ? 'See the cloth' : 'See it worn' }
export function openDetail(id, from, still) {
  const s = shown = byId[id], d = $('#detail')
  look(false)
  $('.dpic').style.setProperty('--c', s.card)
  $('#dName').textContent = s.name; $('.dprice').textContent = rupees(s.price); $('.dnote').textContent = s.note
  $('.dcoll').textContent = COLLECTIONS.find(c => c.id === s.in).name
  d.showModal()
  if (still || !from) return
  const a = from.getBoundingClientRect(), b = d.getBoundingClientRect()
  gsap.killTweensOf(d)
  gsap.fromTo(d, { x: a.x + a.width / 2 - b.x - b.width / 2, y: a.y + a.height / 2 - b.y - b.height / 2, scale: a.height / b.height, rotationY: -75, transformPerspective: 1400 },
    { x: 0, y: 0, scale: 1, rotationY: 0, duration: .9, ease: 'expo.out', clearProps: 'transform' })
  gsap.fromTo('.dtext>*', { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, stagger: .05, delay: .25, duration: .6, ease: 'power3.out' })
}

export function initShop(still) {
  $$('[data-shop]').forEach(e => e.textContent = SHOP.name)
  document.title = `${SHOP.name} Sarees`
  $('#footWa').href = wa(`Hello ${SHOP.name}, I have a question about a saree.`)
  $('#bagBtn').onclick = () => {
    $('#bag').showModal()
    if (!still) gsap.fromTo('#bag', { xPercent: 100, rotationY: -25, transformPerspective: 1200, transformOrigin: '100% 50%' }, { xPercent: 0, rotationY: 0, duration: .7, ease: 'expo.out', clearProps: 'transform' })
  }
  $('#bag ul').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; bag[b.dataset.k] += +b.dataset.d; if (bag[b.dataset.k] < 1) delete bag[b.dataset.k]; drawBag() }
  $('.worn').onclick = e => { look(e.target.getAttribute('aria-pressed') !== 'true'); if (!still) gsap.fromTo('.dpic img', { rotationY: 70, transformPerspective: 1200 }, { rotationY: 0, duration: .8, ease: 'expo.out' }) }
  $('#dAdd').onclick = () => { add(shown.id); $('#detail').close() }
  for (const d of $$('dialog')) d.onclick = e => { if (e.target === d || e.target.closest('[data-close]')) d.close() }
  // look closer: the cloth grows under the pointer
  const p = $('.dpic')
  p.onpointermove = e => { if (e.pointerType !== 'mouse' || still || p.classList.contains('on')) return; const r = p.getBoundingClientRect()
    gsap.to('.dpic img', { scale: 1.9, transformOrigin: `${(e.clientX - r.x) / r.width * 100}% ${(e.clientY - r.y) / r.height * 100}%`, duration: .6, overwrite: true }) }
  p.onpointerleave = () => gsap.to('.dpic img', { scale: 1, duration: .6, overwrite: true })
  drawBag()
}
