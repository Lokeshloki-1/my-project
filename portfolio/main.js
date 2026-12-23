import c from './content.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, ch => `&#${ch.charCodeAt(0)};`);
const card = (side, html) => `<div class="card ${side}">${html}</div>`;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const names = { home: 'Home', about: 'About', skills: 'Skills', experience: 'Experience', work: 'Work', contact: 'Contact' };
const isDark = id => ['home', 'work', 'contact'].includes(id);
const body = {
  home: `<div class="hero"><h1>${esc(c.name)}, <span>${esc(c.tagline)}</span></h1><p class="lead">${esc(c.intro)}</p>
    <div class="facts"><ul>${c.focus.map(f => `<li>${esc(f)}</li>`).join('')}</ul><div><b>Role</b>${esc(c.role)}</div><div><b>Based in</b>${esc(c.place)}</div><div><b>Local time</b><span id="clock"></span></div></div></div>`,
  about: card('r', `<h2>${esc(c.about.title[0])} <span>${esc(c.about.title[1])}</span></h2><p>${esc(c.about.text)}</p>
    <div class="stats">${c.about.stats.map(([n, l]) => `<div><b>${esc(n)}</b><span class="meta">${esc(l)}</span></div>`).join('')}</div>`),
  skills: c.skills.map(([n, d, list], i) => card(i % 2 ? 'r' : '', `<h2>${esc(n)}</h2><p>${esc(d)}</p><div class="tags">${list.map(t => `<span>${esc(t)}</span>`).join('')}</div>`)).join(''),
  experience: c.experience.map(([when, org, role, text], i) => card(i % 2 ? 'r' : '', `<h2>${esc(when)}</h2><h3>${esc(org)}</h3><p class="meta">${esc(role)}</p><p>${esc(text)}</p>`)).join(''),
  work: card('', '<h2>Selected <span>work.</span></h2>') + c.work.map(([n, kind, text, , stack], i) =>
    card(i % 2 ? 'r' : '', `<p class="meta">${esc(kind)}</p><h3>${esc(n)}</h3><p>${esc(text)}</p><p class="meta">${esc(stack)}</p>`)).join(''),
  contact: card('', `<h2>Have an idea? <span>Let's build it.</span></h2><a class="mail" href="mailto:${esc(c.email)}">${esc(c.email)}</a>
    <div class="row"><button class="pill" id="copy">Copy email</button>${c.links.map(([n, u]) => `<a class="pill" href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join('')}</div>`)
    + `<footer><span>© ${new Date().getFullYear()} ${esc(c.name)}</span><a href="#home">Back to top</a></footer>`,
};

document.title = `${c.name}, ${c.role}`;
$('brand').textContent = c.name;
$('status').textContent = c.status;
document.querySelector('nav').innerHTML = Object.entries(names).map(([id, n]) => `<a href="#${id}">${n}</a>`).join('');
$('main').innerHTML = Object.entries(body).map(([id, html]) => `<section id="${id}" class="${isDark(id) ? 'dark' : ''}">${html}</section>`).join('');

const clock = () => { $('clock').textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: c.timeZone }); };
clock();
setInterval(clock, 10000);

$('copy').onclick = () => navigator.clipboard.writeText(c.email).then(() => { $('copy').textContent = 'Copied'; }, () => { $('copy').textContent = 'Copy failed'; });
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  e.preventDefault();
  $(a.hash.slice(1)).scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
});

// Highlight the current section, switch the light/dark theme, move the rail marker
const sections = [...document.querySelectorAll('section')];
const links = [...document.querySelectorAll('nav a')];
const spy = () => {
  const i = Math.max(0, sections.findLastIndex(s => s.getBoundingClientRect().top < innerHeight * 0.55));
  const id = sections[i].id;
  links.forEach((a, n) => a.classList.toggle('on', n === i));
  document.body.dataset.theme = isDark(id) ? 'dark' : 'light';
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

// The dragon's fire: a rushing, crackling noise over a low growl; heard only when sound is on
addEventListener('dragon-fire', () => {
  if (!audio || $('sound').getAttribute('aria-pressed') !== 'true') return;
  const t = audio.currentTime + 0.05, start = t + 0.5, len = 2.4, buf = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate), d = buf.getChannelData(0);
  let brown = 0, crack = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; brown = brown * 0.985 + w * 0.07; if (Math.random() < 0.0006) crack = 0.8; crack *= 0.992; d[i] = brown + w * (0.05 + crack * 0.35); }
  const noise = audio.createBufferSource(), growl = audio.createOscillator(), rush = audio.createBiquadFilter(), low = audio.createBiquadFilter(), g = audio.createGain(), gg = audio.createGain();
  noise.buffer = buf; rush.frequency.setValueAtTime(300, start); rush.frequency.linearRampToValueAtTime(2600, start + 0.25); rush.frequency.exponentialRampToValueAtTime(260, start + len);
  g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(0.55, start + 0.12); g.gain.setValueAtTime(0.5, start + 1.5); g.gain.exponentialRampToValueAtTime(0.002, start + len);
  growl.type = 'sawtooth'; growl.frequency.setValueAtTime(48, t); growl.frequency.linearRampToValueAtTime(82, start); growl.frequency.exponentialRampToValueAtTime(38, start + len); low.frequency.value = 420;
  gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.16, start); gg.gain.exponentialRampToValueAtTime(0.002, start + len);
  noise.connect(rush).connect(g).connect(audio.destination); growl.connect(low).connect(gg).connect(audio.destination);
  noise.start(start); growl.start(t); growl.stop(start + len);
});

// The counter eases towards how far loading really is. The page works without WebGL.
let goal = 0.3, shown = 0;
const finish = () => { goal = 1; };
import('./scene.js').then(m => { goal = 0.7; return m.start(c, calm); }).then(finish, e => { console.warn('3D scene disabled:', e); finish(); });
(function tick() {
  shown = Math.min(goal, shown + 0.02);
  $('count').textContent = String(Math.round(shown * 100)).padStart(3, '0');
  $('loader').style.setProperty('--p', shown);
  if (shown < 1) requestAnimationFrame(tick); else $('loader').classList.add('done');
})();
