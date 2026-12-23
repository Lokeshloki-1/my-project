import c from './content.js';
import { view } from './view.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, ch => `&#${ch.charCodeAt(0)};`);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// --- the stations: one yellow board each
const names = c.stations;
const sign = ([ta, en], tag = 'h2') => `<${tag}><span lang="ta">${esc(ta)}</span><span class="en">${esc(en)}</span></${tag}>`;
const rows = list => `<dl>${list.map(([a, b, d]) => `<div><dt>${esc(a)}</dt><dd>${b}<small>${esc(d)}</small></dd></div>`).join('')}</dl>`;
const stops = [
  ['home', sign([c.nameTamil, c.name], 'h1') + `<p>${esc(c.intro)}</p><p class="foot"><span>${esc(c.role)}</span><span>${esc(c.place)}</span><span>${esc(c.status)}</span></p>`],
  ['about', sign(names.about) + `<p>${esc(c.about)}</p>`],
  ['skills', sign(names.skills) + rows(c.skills.map(([n, d, t]) => [n, esc(d), t]))],
  ['experience', sign(names.experience) + rows(c.experience.map(([w, r, t]) => [w, esc(r), t]))],
  ...c.work.map(([n, d, t], i) => ['work', `<p class="sub"><span lang="ta">${esc(names.work[0])}</span><span>${esc(names.work[1])} ${i + 1} of ${c.work.length}</span></p><h2><span class="en">${esc(n)}</span></h2><p>${esc(d)}</p><p class="foot"><span>${esc(t)}</span></p>`]),
  ['contact', sign(names.contact) + `<p>${esc(c.contact)}</p><a class="mail" href="mailto:${esc(c.email)}">${esc(c.email)}</a>
    <p class="foot"><button id="copy">Copy email</button>${c.links.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join('')}<a href="photos.html">Photo credits</a></p>`],
];
const ids = Object.keys(names), first = id => stops.findIndex(s => s[0] === id);
document.title = `${c.name}, ${c.role}`;
$('#brand').textContent = c.name;
$('#main').innerHTML = stops.map(([id, html], i) => `<section ${first(id) === i ? `id="${id}"` : ''} aria-label="${esc(names[id][1])}"><div class="board">${html}</div><div class="platform"></div></section>`).join('');
$('nav').innerHTML = ids.map(id => `<a href="#${id}" style="--at:${first(id) / (stops.length - 1)}"><span>${esc(names[id][1])}</span></a>`).join('') + '<i></i>';
$('#copy').onclick = e => navigator.clipboard.writeText(c.email).then(() => { e.target.textContent = 'Copied'; }, () => { e.target.textContent = 'Copy failed'; });

// --- scrolling drives the train. Each station holds for a while, the ride is in between.
const LEG = 16; // distance between stations, in screen heights
const sections = [...document.querySelectorAll('section')], links = [...document.querySelectorAll('nav a')];
const gap = () => innerHeight * 1.7;
$('#track').style.height = `calc(${(stops.length - 1) * 170}vh + 100vh)`;
const goTo = (i, smooth = true) => scrollTo({ top: i * gap(), behavior: calm || !smooth ? 'auto' : 'smooth' });
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (a) { e.preventDefault(); goTo(first(a.hash.slice(1))); }
});
// Tabbing to a link on another board takes the train there
$('#main').addEventListener('focusin', e => { const i = sections.indexOf(e.target.closest('section')); $('#main').scrollLeft = 0; if (Math.abs(at - i) > .5) goTo(i, false); });
addEventListener('keydown', e => {
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (d) goTo(clamp(Math.round(scrollY / gap()) + d, 0, stops.length - 1));
});

const where = () => {
  const p = clamp(scrollY / gap(), 0, stops.length - 1), i = Math.floor(p), hold = .2;
  return i + clamp((p - i - hold) / (1 - 2 * hold));
};
const ride = p => { const i = Math.floor(p), f = p - i; return (i + f * f * (3 - 2 * f)) * LEG; }; // pull away, brake
let at = calm ? where() : where() - .42, still = 0, lastY = scrollY, lastS = ride(at), prev = 0, draw, near = -1, sound, joint = 0;
const frame = now => {
  requestAnimationFrame(frame);
  const dt = clamp((now - prev) / 1000, .001, .05); prev = now;
  still = scrollY === lastY ? still + dt : 0; lastY = scrollY;
  let goal = where();
  if (calm || still > .3) goal = Math.round(goal); // stopped half way: roll on to the nearest station
  const d = goal - at, max = Math.max(.4, Math.abs(d) * .9) * dt;
  at = calm || Math.abs(d) < .0015 ? goal : at + clamp(d * dt * 8, -max, max);

  const s = ride(at), v = calm ? 0 : (s - lastS) / dt; lastS = s;
  const fast = clamp(Math.abs(v) / 9), jolt = Math.sin(now * .031) * Math.sin(now * .0173) * fast * .0035;
  draw?.(s, v, jolt);
  sections.forEach((el, i) => {
    const x = i * LEG - s, on = Math.abs(x) < Math.max(3.4, innerWidth / innerHeight + 2);
    el.style.visibility = on ? '' : 'hidden';
    if (on) el.style.transform = `translate3d(${x * innerHeight}px,${jolt * innerHeight}px,0)`;
  });
  $('#door').style.transform = `translate3d(0,${-jolt * innerHeight * .8}px,0)`;
  $('#speed b').textContent = Math.round(Math.abs(v) * 9);
  $('nav').style.setProperty('--p', clamp(s / LEG / (stops.length - 1)));
  const n = Math.round(clamp(at, 0, stops.length - 1));
  if (n !== near) { near = n; links.forEach((a, k) => ids[k] === stops[n][0] ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')); }
  sound?.(s, fast);
};

// --- sound: wind, and wheels over the rail joints. Off until asked for.
$('#sound').onclick = () => {
  const on = $('#sound').getAttribute('aria-pressed') !== 'true';
  $('#sound').setAttribute('aria-pressed', on);
  $('#sound').textContent = on ? 'Sound on' : 'Sound off';
  if (!sound) {
    const ac = new AudioContext(), out = ac.createGain(), buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    out.connect(ac.destination);
    const noise = (freq, type) => { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = buf; n.loop = true; f.type = type; f.frequency.value = freq; g.gain.value = 0; n.connect(f).connect(g).connect(out); n.start(); return g.gain; };
    const wind = noise(420, 'lowpass'), rumble = noise(90, 'lowpass'), clack = noise(1500, 'bandpass'), thud = noise(180, 'lowpass');
    const hit = (t, k) => { for (const [g, a] of [[clack, .16], [thud, .8]]) { g.setValueAtTime(a * k, t); g.exponentialRampToValueAtTime(.0001, t + .07); } };
    sound = (s, fast) => {
      wind.setTargetAtTime(fast * .22, ac.currentTime, .1); rumble.setTargetAtTime(.05 + fast * .5, ac.currentTime, .1);
      const j = Math.floor(s / 1.9);
      if (j !== joint && fast > .02) { hit(ac.currentTime, .4 + fast * .6); hit(ac.currentTime + .11, .3 + fast * .5); }
      joint = j;
    };
    sound.out = out;
  }
  sound.out.gain.value = on ? .8 : 0;
};

if (location.hash && first(location.hash.slice(1)) > 0) { goTo(first(location.hash.slice(1)), false); at = where(); lastS = ride(at); }
Promise.all([view($('#view'), LEG, stops.length).then(d => { draw = d; }, e => { console.warn('No moving view:', e); document.body.classList.add('still'); }), document.fonts.ready])
  .then(() => { $('#wait').classList.add('done'); requestAnimationFrame(t => { prev = t; frame(t); }); });
