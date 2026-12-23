import c from './content.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, ch => `&#${ch.charCodeAt(0)};`);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// The flight: [section, place, distance from Earth in km, its label, text]
const LY = 9.46e12;
const block = ([title, text, extra]) => `<h2>${esc(title)}</h2><p>${esc(text)}</p><p class="what">${esc(extra)}</p>`;
const [jobA, jobB] = c.experience.map(([role, org, text]) => `<h2>${esc(role)}</h2><p class="what">${esc(org)}</p><p>${esc(text)}</p>`);
const stops = [
  ['home', 'Earth orbit', 400, `<h1>${esc(c.name)}</h1><p class="lead">${esc(c.intro)}</p><p class="facts">${esc(c.role)}, ${esc(c.place)}. ${esc(c.status)}.</p>`],
  ['about', 'The Moon', 384400, `<h2>About me</h2><p>${esc(c.about)}</p>`],
  ['skills', 'Mars', 2.25e8, block(c.skills[0])],
  ['skills', 'Jupiter', 7.1e8, block(c.skills[1])],
  ['skills', 'Saturn', 1.4e9, block(c.skills[2])],
  ['experience', 'Uranus', 2.9e9, jobA],
  ['experience', 'Neptune', 4.5e9, jobB],
  ['work', 'Pluto', 5.9e9, block(c.work[0])],
  ['work', 'Proxima Centauri', 4.2 * LY, block(c.work[1])],
  ['work', 'Andromeda', 2.5e6 * LY, block(c.work[2])],
  ['contact', 'Black hole M87*', 5.5e7 * LY, `<h2>Say hello</h2><p>${esc(c.contact)}</p><a class="mail" href="mailto:${esc(c.email)}">${esc(c.email)}</a>
    <div class="row"><button id="copy">Copy email</button>${c.links.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join('')}<a href="credits.html">Image credits</a></div>`],
];
const names = { home: 'Home', about: 'About', skills: 'Skills', experience: 'Experience', work: 'Work', contact: 'Contact' };
const first = id => stops.findIndex(s => s[0] === id);
document.title = `${c.name}, ${c.role}`;
$('#brand').textContent = c.name;
$('#main').innerHTML = stops.map(([id, place, , html], i) => `<section ${first(id) === i ? `id="${id}"` : ''} class="${i % 2 ? 'right' : ''}" aria-label="${names[id]}"><div class="card">${html}</div></section>`).join('');
$('nav').innerHTML = Object.entries(names).filter(([id]) => id !== 'home').map(([id, n]) => `<a href="#${id}">${n}</a>`).join('');
$('#copy').onclick = e => navigator.clipboard.writeText(c.email).then(() => { e.target.textContent = 'Copied'; }, () => { e.target.textContent = 'Copy failed'; });

const sections = [...document.querySelectorAll('section')], links = [...document.querySelectorAll('nav a')], last = stops.length - 1;
let leg = 1;
const measure = () => { leg = sections[1].offsetTop - sections[0].offsetTop; };
measure(); addEventListener('resize', measure);
const goTo = (i, smooth = true) => scrollTo({ top: i * leg, behavior: calm || !smooth ? 'auto' : 'smooth' });
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (a) { e.preventDefault(); goTo(first(a.hash.slice(1))); }
});
addEventListener('keydown', e => {
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (d) goTo(clamp(Math.round(scrollY / leg) + d, 0, last));
});
$('#main').addEventListener('focusin', e => { const i = sections.indexOf(e.target.closest('section')); if (i >= 0 && Math.abs(at - i) > .5) goTo(i, false); });

const far = km => {
  if (km < 1e6) return `${(Math.round(km / 100) * 100).toLocaleString('en-IN')} km`;
  if (km < 1e9) return `${Math.round(km / 1e6)} million km`;
  if (km < 1e12) return `${(km / 1e9).toFixed(1)} billion km`;
  const ly = km / LY;
  return ly < 1 ? `${ly.toFixed(2)} light years` : ly < 100 ? `${ly.toFixed(1)} light years` : ly < 1e6 ? `${Math.round(ly).toLocaleString('en-IN')} light years` : `${+(ly / 1e6).toFixed(1)} million light years`;
};
// Each stop holds for a while, then the flight eases out and in again
const where = () => {
  const p = clamp(scrollY / leg, 0, last), i = Math.min(last - 1, Math.floor(p)), hold = .16;
  return i + clamp((p - i - hold) / (1 - 2 * hold));
};
const fly = p => { const i = Math.min(last - 1, Math.floor(p)), f = p - i; return i + f * f * f * (f * (f * 6 - 15) + 10); };
let at = where(), pos = fly(at), idle = 0, lastY = scrollY, prev = 0, near = -1, draw, sound;
const frame = now => {
  const dt = clamp((now - prev) / 1000, .001, .05); prev = now;
  idle = scrollY === lastY ? idle + dt : 0; lastY = scrollY;
  let goal = where();
  if (calm || idle > .3) goal = Math.round(goal); // stopped half way: drift on to the nearest stop
  const d = goal - at, most = Math.max(.32, Math.abs(d) * 1.1) * dt;
  at = calm || Math.abs(d) < .0004 ? goal : at + clamp(d * dt * 5, -most, most);
  const p = fly(at), speed = calm ? 0 : (p - pos) / dt; pos = p;
  draw?.(now / 1000, dt, p, speed);
  sound?.(Math.abs(speed));
  const n = Math.round(at), i = Math.min(last - 1, Math.floor(p)), f = p - i;
  sections.forEach((s, k) => s.classList.toggle('show', Math.abs(p - k) < .06));
  $('#log b').textContent = stops[n][1];
  $('#log span').textContent = `about ${far(Math.exp(Math.log(stops[i][2]) * (1 - f) + Math.log(stops[i + 1][2]) * f))} from home`;
  $('#log').style.setProperty('--p', p / last);
  if (n !== near) { near = n; links.forEach(a => (a.hash.slice(1) === stops[n][0] ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'))); }
};

// Low hum of the ship, louder at speed. Off until asked for.
$('#sound').onclick = () => {
  const on = $('#sound').getAttribute('aria-pressed') !== 'true';
  $('#sound').setAttribute('aria-pressed', on);
  $('#sound').textContent = on ? 'Sound on' : 'Sound off';
  if (!sound) {
    const ac = new AudioContext(), out = ac.createGain(), low = ac.createBiquadFilter(), buf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const air = ac.createBufferSource(), airGain = ac.createGain(), pad = ac.createGain();
    air.buffer = buf; air.loop = true; low.type = 'lowpass'; low.frequency.value = 90; airGain.gain.value = .3; pad.gain.value = .05;
    air.connect(low).connect(airGain).connect(out); air.start();
    [55, 82.4, 110.3, 164.6, 220.5].forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), dep = ac.createGain();
      o.frequency.value = f; g.gain.value = .5; lfo.frequency.value = .04 + i * .023; dep.gain.value = .4;
      lfo.connect(dep).connect(g.gain); o.connect(g).connect(pad); o.start(); lfo.start();
    });
    pad.connect(out); out.connect(ac.destination);
    sound = v => { const k = clamp(v * 1.4); low.frequency.setTargetAtTime(90 + k * 700, ac.currentTime, .15); airGain.gain.setTargetAtTime(.3 + k * .5, ac.currentTime, .15); };
    sound.out = out; sound.ac = ac;
  }
  sound.out.gain.setTargetAtTime(on ? .7 : 0, sound.ac.currentTime, .2);
};

if (location.hash && first(location.hash.slice(1)) > 0) { goTo(first(location.hash.slice(1)), false); at = where(); pos = fly(at); }
const show = () => $('#wait').classList.add('done');
const loop = t => { requestAnimationFrame(loop); frame(t); };
const begin = () => { show(); requestAnimationFrame(t => { prev = t; loop(t); }); };
import('./space.js').then(m => m.start($('#space'), { calm, stops: stops.length, progress: p => $('#wait').style.setProperty('--p', p) }))
  .then(d => { draw = d; document.body.classList.add('live'); begin(); }, e => { console.warn('3D view disabled:', e); begin(); });
