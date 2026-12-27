/* The board round him: once he stands, ten cards fly in one after another, five on each side, each with a design of its own (a globe, a diagram, steps, a table ...).
   On an upright screen there is less room, and each is a picture (hud/01.jpg to hud/10.jpg).
   Press one, or say its name, and it comes to the front, with its picture (hud/01.jpg to hud/10.jpg) beside it; Previous and Next (or the arrow keys) go through all ten; Close, Escape or a press beside it puts it back.
   The cards step aside while he moves over them.
   Also here: LUSY, the hologram at the left while he hangs. It goes when the last wire is cut. */
window.ROBOT_HUD = (() => {
  const boot = document.getElementById("boot"), make = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };
  // line icons, 24 by 24
  const ICONS = {
    people: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M3 19v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1M16 5.5a3 3 0 0 1 0 5M18 13.4a5 5 0 0 1 3 4.6v1", layers: "M12 3 3 8l9 5 9-5-9-5M3 12l9 5 9-5M3 16l9 5 9-5", shield: "M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3M8.5 12l2.5 2.5 4.5-5", list: "M7 4H5v17h14V4h-2M9 2.5h6v3.5H9zM8.5 11l1 1 2-2M13.5 11H16M8.5 16l1 1 2-2M13.5 16H16",
    gear: "M18.2 10.3L21.1 10.6L21.1 13.4L18.2 13.7L17.5 15.2L19.4 17.4L17.4 19.4L15.2 17.5L13.7 18.2L13.4 21.1L10.6 21.1L10.3 18.2L8.8 17.5L6.6 19.4L4.6 17.4L6.5 15.2L5.8 13.7L2.9 13.4L2.9 10.6L5.8 10.3L6.5 8.8L4.6 6.6L6.6 4.6L8.8 6.5L10.3 5.8L10.6 2.9L13.4 2.9L13.7 5.8L15.2 6.5L17.4 4.6L19.4 6.6L17.5 8.8ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6", page: "M6 3h8l4 4v14H6V3M14 3v4h4M9 12h6M9 16h6", check: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8 12l3 3 5-6", nodes: "M12 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4M5 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4M19 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4M11 8l-5 8M13 8l5 8M7 18h10", chart: "M4 20V13h3v7M10.5 20V9h3v11M17 20V5h3v15M3 9l6-5 4 2 6-4",
    factory: "M3 21V10l6 4v-4l6 4V4h5v17H3M7 17h2M12 17h2", shirt: "M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3a4 4 0 0 1-8 0", trade: "M3 8h15l-4-4M21 16H6l4 4", cart: "M3 4h2l3 11h10l2.5-8H6.5M9 19.5h.01M17 19.5h.01", globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18", bolt: "M13 2 5 14h6l-1 8 8-12h-6l1-8", coins: "M12 4c4 0 7 1 7 2.5S16 9 12 9 5 8 5 6.5 8 4 12 4M5 6.5v11C5 19 8 20 12 20s7-1 7-2.5v-11M5 12c0 1.5 3 2.5 7 2.5s7-1 7-2.5",
    scale: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5M4 4l6 6M20 4l-6 6M4 20l6-6M20 20l-6-6", leaf: "M12 21v-8M12 13c0-5 3-7 8-7 0 5-3 7-8 7M12 16c0-4-3-6-8-6 0 4 3 6 8 6", lock: "M6 11h12v10H6V11M8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 15v2", eye: "M2 12c3-5 6.5-7 10-7s7 2 10 7c-3 5-6.5 7-10 7s-7-2-10-7M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6", user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1", sliders: "M3 7h8M15 7h6M13 5v4M3 17h4M11 17h10M9 15v4M3 12h12M19 12h2M17 10v4", data: "M12 3c4 0 7 1 7 2.5S16 8 12 8 5 7 5 5.5 8 3 12 3M5 5.5v13C5 20 8 21 12 21s7-1 7-2.5v-13M5 12c0 1.5 3 2.5 7 2.5s7-1 7-2.5",
  };
  const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`, art = (n) => `<span class="art art--${n}"><img src="hud/art-${n}.jpg" alt="" draggable="false"></span>`;
  const set = (list, f) => list.map(([n, t], k) => `<span class="k" style="--k:${k}">${f(n, t, k)}</span>`).join("");
  // label, title, and what the card shows: each has a design of its own
  const CARDS = [
    ["Overview", "Overview", `${art("01")}<svg class="orbit" viewBox="0 0 200 120" aria-hidden="true"><ellipse cx="100" cy="66" rx="92" ry="20"/><ellipse class="run" cx="100" cy="66" rx="92" ry="20"/></svg>`],
    ["Products", "Products", `<span class="nodes">${set([["people", "HRMS"], ["layers", "ERP"], ["shield", "Compliance"], ["list", "Audit"], ["gear", "Automation"]], (n, t) => icon(n) + `<b>${t}</b>`)}</span>`],
    ["Workforce", "Meet your intelligent AI workforce", `${art("03")}<span class="scan"></span><span class="cap">Intelligent AI workforce</span>`],
    ["Actions", "From instructions to actions", `<span class="flow"><span class="k" style="--k:0">${icon("list")}<b>Instructions</b></span><i></i>${art("04")}<i></i><span class="k" style="--k:2">${icon("check")}<b>Actions</b></span></span>`],
    ["Process", "How it works", `<span class="steps">${set([["page", "Input"], ["gear", "Process with AI"], ["nodes", "Automate"], ["chart", "Get results"]], (n, t, k) => `<em>${k + 1}</em>${icon(n)}<b>${t}</b>`)}</span>`],
    ["Business", "Built around your business", `${art("06")}<span class="trades">${set([["factory", "Manufacturing"], ["shirt", "Textile"], ["trade", "Trading"], ["cart", "Retail"], ["gear", "Services"], ["globe", "Global business"]], (n, t) => icon(n) + `<b>${t}</b>`)}</span>`],
    ["Compare", "Traditional software vs. AI-powered software", `<span class="versus"><span class="k" style="--k:0"><b>Traditional</b><b>AI-powered</b></span>${set([["Manual work", "Automated actions"], ["More time", "Faster and smarter"], ["Higher cost", "Cost efficient"], ["Limited automation", "Predictive insights"]], (a, b) => `<span class="no">${a}</span><span class="yes">${b}</span>`)}</span>`],
    ["Benefits", "Why choose our platform?", `<span class="gains">${art("08")}<span>${set([["bolt", "Save time"], ["coins", "Reduce cost"], ["chart", "Increase productivity"], ["scale", "Scalable"], ["layers", "Flexible"], ["leaf", "Business growth"]], (n, t) => icon(n) + `<b>${t}</b>`)}</span></span>`],
    ["Security", "Security, privacy and control", `${art("09")}<span class="locks">${set([["data", "Data security"], ["lock", "Encryption"], ["eye", "Privacy protection"], ["user", "Access control"], ["sliders", "Full control"], ["shield", "Compliance ready"]], (n, t) => icon(n) + `<b>${t}</b>`)}</span>`],
    ["Vision", "Our vision", `${art("10")}<span class="goals">${set([["leaf", "Smarter businesses"], ["nodes", "Sustainable growth"], ["globe", "Global impact"], ["people", "AI for everyone"]], (n, t) => icon(n) + `<b>${t}</b>`)}</span>`],
  ];

  /* ---------- LUSY ---------- */
  const name = make("div", "lusy"); name.setAttribute("role", "img"); name.setAttribute("aria-label", "LUSY");
  const letters = [..."LUSY"].map((c, i) => `<text x="50" y="${70 + i * 77}">${c}</text>`).join("");
  name.innerHTML = `<svg viewBox="0 0 100 404" aria-hidden="true"><defs>
    <linearGradient id="lsBeam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#4fd2ff" stop-opacity=".62"/><stop offset=".35" stop-color="#2a9dff" stop-opacity=".2"/><stop offset="1" stop-color="#2a9dff" stop-opacity="0"/></linearGradient>
    <linearGradient id="lsInk" x1="0" y1="0" x2="0" y2="404" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#e9fbff" stop-opacity=".9"/><stop offset=".75" stop-color="#6fd6ff" stop-opacity=".55"/><stop offset="1" stop-color="#2a9dff" stop-opacity=".4"/></linearGradient>
    <radialGradient id="lsPool"><stop offset="0" stop-color="#d8f6ff" stop-opacity=".95"/><stop offset=".3" stop-color="#48bdff" stop-opacity=".6"/><stop offset="1" stop-color="#0a63d8" stop-opacity="0"/></radialGradient>
    <pattern id="lsLines" width="100" height="3.4" patternUnits="userSpaceOnUse"><rect width="100" height="1.7" fill="#fff"/><rect y="1.7" width="100" height="1.7" fill="#777"/></pattern><mask id="lsMask"><rect width="100" height="404" fill="url(#lsLines)"/></mask></defs>
    <path class="lusy__beam" d="M28 370 L2 4 H98 L72 370 Z" fill="url(#lsBeam)"/>
    <ellipse cx="50" cy="374" rx="50" ry="17" fill="url(#lsPool)"/>
    <g fill="none" stroke="#7fe0ff"><ellipse cx="50" cy="374" rx="47" ry="13" stroke-width="1.2"/><ellipse class="lusy__run" cx="50" cy="374" rx="38" ry="10" stroke-width="2" stroke-dasharray="22 9 5 9"/><ellipse cx="50" cy="374" rx="26" ry="6.6" stroke-width="1.4"/><ellipse class="lusy__run lusy__run--b" cx="50" cy="381" rx="49" ry="14" stroke-width=".8" stroke-dasharray="3 6"/></g>
    <g class="lusy__up" fill="#c9f4ff">${[22, 35, 48, 63, 77].map((x, i) => `<circle cx="${x}" cy="364" r="${1 + i % 2 * 0.6}" style="--n:${i}"/>`).join("")}</g>
    <g class="lusy__name"><g class="lusy__glow">${letters}</g><g mask="url(#lsMask)" fill="url(#lsInk)">${letters}</g><g class="lusy__line">${letters}</g></g></svg>`;
  document.getElementById("boot3d").after(name);

  /* ---------- the cards ---------- */
  const two = (i) => String(i + 1).padStart(2, "0"), file = (i) => `hud/${two(i)}.jpg`, ticks = (e) => { for (const c of ["tl", "tr", "bl", "br"]) e.append(make("i", "tick tick--" + c)); return e; };
  const sides = [make("div", "hud hud--l"), make("div", "hud hud--r")];
  const cards = CARDS.map(([kind, title, inside], i) => {
    const b = make("button", "hud__c hud__c--" + two(i)), body = make("span", "hud__b"), h = make("span", "hud__h", `${two(i)} // ${kind}`), f = make("span", "hud__f"), img = document.createElement("img"); b.type = "button"; b.style.setProperty("--i", i); b.setAttribute("aria-label", "Open: " + title);
    img.src = file(i); img.alt = ""; img.draggable = false; f.append(img); body.innerHTML = inside; b.append(h, f, body); ticks(b); sides[i < 5 ? 0 : 1].append(b); b.addEventListener("click", () => open(i)); return b;
  });

  /* ---------- one card at the front ---------- */
  const layer = make("div", "hudbig"), box = make("div", "hudbig__box"), body = make("div", "hudbig__in"), nav = make("div", "hudbig__nav"), count = make("span", "hudbig__n"); layer.hidden = true;
  box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.tabIndex = -1;
  const button = (text, go) => { const b = make("button", "hudbig__b", text); b.type = "button"; b.addEventListener("click", go); return b; };
  nav.append(button("Previous", () => turn(-1)), count, button("Next", () => turn(1)), button("Close", () => close())); box.append(body, nav); ticks(box); layer.append(box); boot.append(...sides, layer);
  // the light he is projected from: a beam and rings under the picture
  const BASE = '<svg class="holo__base" viewBox="0 0 300 432" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="hbBeam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#58d4ff" stop-opacity=".6"/><stop offset=".4" stop-color="#2a9dff" stop-opacity=".16"/><stop offset="1" stop-color="#2a9dff" stop-opacity="0"/></linearGradient><radialGradient id="hbPool"><stop offset="0" stop-color="#e2f9ff"/><stop offset=".3" stop-color="#48bdff" stop-opacity=".6"/><stop offset="1" stop-color="#0a63d8" stop-opacity="0"/></radialGradient></defs><path d="M100 404 L0 30 H300 L200 404 Z" fill="url(#hbBeam)"/><ellipse cx="150" cy="404" rx="140" ry="26" fill="url(#hbPool)"/><g fill="none" stroke="#8fe6ff"><ellipse cx="150" cy="404" rx="132" ry="21" stroke-width="1.4"/><ellipse class="run" cx="150" cy="404" rx="106" ry="16" stroke-width="2.6" stroke-dasharray="46 16 9 16"/><ellipse cx="150" cy="404" rx="70" ry="10" stroke-width="1.6"/></g></svg>';
  let at = -1, leaving = null, seen = new Set();
  function fill(i) {
    at = i; seen.add(i); const [kind, title, inside] = CARDS[i], f = make("div", "hudbig__f"), holo = make("div", "holo"), img = document.createElement("img"), side = make("div", "hudbig__t"); img.src = file(i); img.alt = title; holo.append(img); f.innerHTML = BASE; f.append(holo); box.setAttribute("aria-label", title); count.textContent = `${two(i)} / ${CARDS.length}`;
    side.append(make("p", "hud__h", `${two(i)} // ${kind}`), make("h2", "hudbig__h", title));
    const b = make("div", "hud__b hud__b--" + two(i)); b.innerHTML = inside; side.append(b);
    body.replaceChildren(f, side); body.scrollTop = 0;
  }
  // it grows out of its place on the board, and shrinks back into it
  const place = () => { const a = cards[at].getBoundingClientRect(), b = box.getBoundingClientRect(); return { transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width}, ${a.height / b.height})`, opacity: 0.2 }; };
  function open(i) { if (leaving) { leaving.cancel(); leaving = null; } fill(i); layer.hidden = false; layer.classList.remove("off"); box.animate([place(), { transform: "none", opacity: 1 }], { duration: 480, easing: "cubic-bezier(.2,.7,.2,1)" }); box.focus({ preventScroll: true }); }
  const turn = (d) => { fill((at + d + CARDS.length) % CARDS.length); body.animate([{ opacity: 0, transform: `translateX(${d * 34}px)` }, { opacity: 1, transform: "none" }], { duration: 300, easing: "ease-out" }); };
  function close(now) {
    if (layer.hidden || (leaving && !now)) return; const end = () => { layer.hidden = true; leaving = null; const c = cards[at]; if (c && layer.contains(document.activeElement)) c.focus({ preventScroll: true }); };
    if (now) { if (leaving) leaving.cancel(); return end(); } layer.classList.add("off"); leaving = box.animate([{ transform: "none", opacity: 1 }, place()], { duration: 320, easing: "cubic-bezier(.5,0,.6,1)", fill: "forwards" }); const mine = leaving; mine.onfinish = () => { if (leaving !== mine) return; end(); mine.cancel(); };
  }
  for (const k of ["wheel", "touchstart", "touchmove", "touchend"]) layer.addEventListener(k, (e) => e.stopPropagation(), { passive: true });      // the scene behind does not zoom or move with it
  layer.addEventListener("click", (e) => { if (e.target === layer) close(); });
  addEventListener("keydown", (e) => {
    if (layer.hidden) return; const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (e.key === "Escape") close(); else if (d) turn(d); else if (e.key === "Tab") { const all = [...nav.querySelectorAll("button")], k = all.indexOf(document.activeElement); all[(k + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus(); } else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);

  let up = false, gone = false, edge = null; addEventListener("resize", () => { edge = null; });
  return {
    show(on) { if (on === up) return; up = on; gone = false; edge = null; boot.classList.toggle("huds", on); if (!on) { close(true); seen.clear(); } },
    leave() { gone = true; close(); },      // he has flown away: the cards go after him (style.css, #boot.gone)
    get done() { return seen.size === CARDS.length && layer.hidden; },      // all ten were opened, and the last one is closed again
    // by voice (robot-voice.js): a card by its number from 0, the next or the last one, and away
    names: CARDS.map((c) => c[1]), get at() { return layer.hidden || leaving ? -1 : at; }, open(i) { if (!up || gone) return false; if (layer.hidden || leaving) open(i); else turn(i - at); return true; }, turn, close() { close(); },
    // where his hands and feet are now (0 to 1 across the window): a side he reaches into fades
    clear(xs) {
      if (!up || !xs.length) return; edge = edge || [sides[0].getBoundingClientRect().right / innerWidth, sides[1].getBoundingClientRect().left / innerWidth];
      const l = Math.min(...xs) < edge[0], r = Math.max(...xs) > edge[1]; sides[0].classList.toggle("dim", l); sides[1].classList.toggle("dim", r);
    },
  };
})();
