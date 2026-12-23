import c from './content.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, ch => `&#${ch.charCodeAt(0)};`);
// Every .stop is one branch in scene.js, in the same order
const card = html => `<div class="stop"><div class="card">${html}</div></div>`;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const names = { home: 'Home', about: 'About', skills: 'Skills', experience: 'Experience', work: 'Work', contact: 'Contact' };
const body = {
  home: `<div class="stop hero"><h1><span class="sr">${esc(c.name)}, </span>${esc(c.tagline)}</h1><p class="lead">${esc(c.intro)}</p>
    <div class="facts"><ul>${c.focus.map(f => `<li>${esc(f)}</li>`).join('')}</ul><div><b>Role</b>${esc(c.role)}</div><div><b>Based in</b>${esc(c.place)}</div><div><b>Local time</b><span id="clock"></span></div></div></div><div class="stop"></div>`,
  about: card(`<h2>${esc(c.about.title[0])} <span>${esc(c.about.title[1])}</span></h2><p>${esc(c.about.text)}</p>
    <div class="stats">${c.about.stats.map(([n, l]) => `<div><b>${esc(n)}</b><span class="meta">${esc(l)}</span></div>`).join('')}</div>`),
  skills: c.skills.map(([n, d, list]) => card(`<h2>${esc(n)}</h2><p>${esc(d)}</p><div class="tags">${list.map(t => `<span>${esc(t)}</span>`).join('')}</div>`)).join(''),
  experience: c.experience.map(([when, org, role, text]) => card(`<h2>${esc(when)}</h2><h3>${esc(org)}</h3><p class="meta">${esc(role)}</p><p>${esc(text)}</p>`)).join(''),
  work: c.work.map(([n, kind, text, stack]) =>
    card(`<p class="meta">Work / ${esc(kind)}</p><h2>${esc(n)}</h2><p>${esc(text)}</p><p class="meta">${esc(stack)}</p>`)).join(''),
  contact: card(`<h2>Have an idea? <span>Let's build it.</span></h2><a class="mail" href="mailto:${esc(c.email)}">${esc(c.email)}</a>
    <div class="row"><button class="pill" id="copy">Copy email</button>${c.links.map(([n, u]) => `<a class="pill" href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join('')}</div>
    <footer><span>© ${new Date().getFullYear()} ${esc(c.name)}</span><a href="photos.html">Photo credits</a><a href="#home">Back to top</a></footer>`),
};

document.title = `${c.name}, ${c.role}`;
$('brand').textContent = c.name;
$('status').textContent = c.status;
document.querySelector('nav').innerHTML = Object.entries(names).map(([id, n]) => `<a href="#${id}">${n}</a>`).join('');
$('main').innerHTML = Object.entries(body).map(([id, html]) => `<section id="${id}">${html}</section>`).join('');

const clock = () => { $('clock').textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: c.timeZone }); };
clock();
setInterval(clock, 10000);

$('copy').onclick = () => navigator.clipboard.writeText(c.email).then(() => { $('copy').textContent = 'Copied'; }, () => { $('copy').textContent = 'Copy failed'; });
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  e.preventDefault();
  const s = $(a.hash.slice(1)), stop = s.querySelector('.stop'), r = stop.getBoundingClientRect();
  scrollTo({ top: s.id === 'home' ? 0 : scrollY + r.top + r.height / 2 - innerHeight / 2, behavior: calm ? 'auto' : 'smooth' });
});

// Highlight the current section and move the rail marker
const sections = [...document.querySelectorAll('section')];
const links = [...document.querySelectorAll('nav a')];
const spy = () => {
  const i = Math.max(0, sections.findLastIndex(s => s.getBoundingClientRect().top < innerHeight * 0.55));
  const id = sections[i].id;
  links.forEach((a, n) => a.classList.toggle('on', n === i));
  const p = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight);
  $('rail').style.setProperty('--p', p * 100 + '%');
  $('rail').querySelector('span').textContent = `${names[id]} ${Math.round(p * 100)}%`;
};
addEventListener('scroll', spy, { passive: true });
addEventListener('resize', spy);
spy();

// Soft ambient chord, off until asked for
let audio, gain;
$('sound').onclick = () => {
  if (!audio) {
    audio = new AudioContext();
    gain = audio.createGain();
    gain.gain.value = 0;
    const low = audio.createBiquadFilter();
    low.frequency.value = 520;
    low.connect(gain).connect(audio.destination);
    [110, 164.8, 220.6, 277.2, 329.1].forEach((f, i) => {
      const osc = audio.createOscillator(), level = audio.createGain(), lfo = audio.createOscillator(), depth = audio.createGain();
      osc.type = 'triangle'; osc.frequency.value = f; level.gain.value = 0.05;
      lfo.frequency.value = 0.05 + i * 0.03; depth.gain.value = 0.035;
      lfo.connect(depth).connect(level.gain);
      osc.connect(level).connect(low);
      osc.start(); lfo.start();
    });
  }
  const on = $('sound').getAttribute('aria-pressed') !== 'true';
  $('sound').setAttribute('aria-pressed', on);
  $('sound').textContent = on ? 'Sound on' : 'Sound off';
  gain.gain.linearRampToValueAtTime(on ? 0.6 : 0, audio.currentTime + 0.8);
};

// The text of a stop appears when the eagle has landed there (-1: it is flying)
const stops = [...document.querySelectorAll('.stop')];
const onStop = n => stops.forEach((s, i) => s.classList.toggle('show', i === n));

// The counter eases towards how far loading really is. The page works without WebGL.
let goal = 0.3, shown = 0;
const finish = () => { goal = 1; };
import('./scene.js').then(m => { goal = 0.7; return m.start(c, calm, onStop); }).then(finish, e => { console.warn('Forest disabled:', e); finish(); });
(function tick() {
  shown = Math.min(goal, shown + 0.02);
  $('count').textContent = String(Math.round(shown * 100)).padStart(3, '0');
  $('loader').style.setProperty('--p', shown);
  if (shown < 1) requestAnimationFrame(tick); else $('loader').classList.add('done');
})();
