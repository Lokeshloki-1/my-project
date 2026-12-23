import c from './content.js';

const esc = s => String(s).replace(/[&<>"]/g, ch => `&#${ch.charCodeAt(0)};`);
const tags = a => `<div class="tags">${a.map(t => `<em>${esc(t)}</em>`).join('')}</div>`;
const section = (id, html) => `<section id="${id}"><div class="card">${html}</div></section>`;
const title = (a, b) => `<h2>${a}<span>${b}</span></h2>`;

document.title = `${c.name} — ${c.role}`;
document.getElementById('brand').textContent = c.name;
document.getElementById('main').innerHTML =
  section('home', `<h1>${esc(c.tagline[0])}<span>${esc(c.tagline[1])}</span></h1><p>${esc(c.intro)}</p><p><small>${esc(c.role)} · ${esc(c.place)} · Scroll ↓</small></p>`) +
  section('about', `${title('Hello,', "I'm " + esc(c.name) + '.')}<p>${esc(c.about)}</p><div class="stats">${c.stats.map(([n, l]) => `<div><b>${esc(n)}</b><small>${esc(l)}</small></div>`).join('')}</div>`) +
  section('skills', title('What I', 'work with.') + c.skills.map(([g, a]) => `<h3>${esc(g)}</h3>${tags(a)}`).join('')) +
  section('work', title('Selected', 'work.') + c.work.map(([n, d, s]) => `<article><h3>${esc(n)}</h3><p>${esc(d)}</p><small>${esc(s)}</small></article>`).join('')) +
  section('contact', `${title("Let's build", 'something.')}<a class="mail" href="mailto:${esc(c.email)}">${esc(c.email)}</a><button id="copy">Copy email</button>${c.links.map(([n, u]) => `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${esc(n)} ↗</a>`).join('')}`);

const copy = document.getElementById('copy');
copy.onclick = () => navigator.clipboard.writeText(c.email).then(() => { copy.textContent = 'Copied ✓'; }, () => { copy.textContent = 'Copy failed'; });

const sections = [...document.querySelectorAll('section')];
const links = [...document.querySelectorAll('nav a')];
const spy = () => {
  const i = sections.findLastIndex(s => s.getBoundingClientRect().top < innerHeight / 2);
  links.forEach((a, n) => a.classList.toggle('on', n === Math.max(i, 0)));
};
addEventListener('scroll', spy, { passive: true });
spy();

// Loader count, then reveal the page.
const loader = document.getElementById('loader');
const t0 = performance.now();
(function tick(now) {
  const p = Math.min(1, Math.max(0, (now - t0) / 1200));
  document.getElementById('count').textContent = String(Math.round(p * 100)).padStart(3, '0');
  loader.style.setProperty('--p', p * 100 + '%');
  if (p < 1) requestAnimationFrame(tick); else loader.classList.add('done');
})(t0);

// The 3D world is optional: the page stays readable if WebGL is unavailable.
import('./scene.js').then(m => m.start(c)).catch(e => console.warn('3D scene disabled:', e));
