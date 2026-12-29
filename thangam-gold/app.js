// Demo data. Replace RATE with the value from your gold-rate API.
const RATE = { perGram: 11416.87, updated: "2026-12-28" };
const GST = 0.03;
const PRODUCTS = [
  { id:"p1", cat:"coin", g:1, k:24, making:.03 }, { id:"p3", cat:"ring", g:3.2, k:22, making:.14 },
  { id:"p5", cat:"bangle", g:16, k:22, making:.12 }, { id:"p6", cat:"earring", g:6.5, k:22, making:.16 },
  { id:"p2", cat:"coin", g:5, k:24, making:.02 }, { id:"p4", cat:"chain", g:8, k:22, making:.1 },
  { id:"p7", cat:"pendant", g:2.8, k:22, making:.15 }, { id:"p8", cat:"ring", g:2, k:22, making:.1 },
];
// Category -> product whose picture stands for it. Pictures are images/<product id>.webp
const CATS = { coin:"p1", ring:"p3", chain:"p4", bangle:"p5", earring:"p6", pendant:"p7" };
const SCHEMES = [{ id:"s1", from:1000, m:11 }, { id:"s2", from:2500, m:24 }, { id:"s3", from:500, m:60 }];
// Drag to rotate: number of views in images/turn/<id>.webp (5 per row) and how many make a full turn.
const VIEWS = { p1:30, p2:30, p3:15, p4:30, p5:30, p6:30, p7:30, p8:30 }, FULL = 30;
const PER_MONTH = { daily: 365/12, weekly: 52/12, monthly: 1 };

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const KEY = "thangam-gold";
const fresh = { lang:"en", theme:"", user:null, cart:{}, plans:[], tx:[], saved:{} };
let S;
try { S = { ...fresh, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { S = { ...fresh }; }
let cat = "all", mode = "inr", freq = "monthly", pending = null;

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage blocked: keep in memory */ } };
const t = (k, v = {}) => (I18N[S.lang][k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n]);
const inr = (n, d = 0) => "₹" + n.toLocaleString("en-IN", { minimumFractionDigits:d, maximumFractionDigits:d });
// Round down so we never show more gold than the money buys.
const floor4 = g => Math.floor(g * 1e4 + 1e-6) / 1e4;
const grams = g => floor4(g).toFixed(4) + " g";
const day = d => new Date(d).toLocaleDateString(S.lang === "ta" ? "ta-IN" : "en-GB", { day:"numeric", month:"short", year:"numeric" });
const price = p => Math.round(p.g * RATE.perGram * p.k / 24 * (1 + p.making) * (1 + GST));
const rows = o => o.map(([k, v, c = ""]) => `<div class="${c}"><dt>${k}</dt><dd>${v}</dd></div>`).join("");
const img = id => `<img src="images/${id}.webp" width="840" height="840" alt="" loading="lazy">`;
const badge = `<svg class="turn" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12c0 2.2-4 4-9 4s-9-1.8-9-4 4-4 9-4c2.5 0 4.7.4 6.3 1.1M18.8 5.5l.3 3.9-3.9.6"/></svg>`;
const cartLines = () => PRODUCTS.filter(p => S.cart[p.id]).map(p => ({ p, n:S.cart[p.id] }));
const cartTotal = () => cartLines().reduce((a, { p, n }) => a + price(p) * n, 0);

let toastT;
function toast(m) { const e = $("#toast"); e.textContent = m; e.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove("on"), 3500); }
function go(id) { $(id).scrollIntoView(); }

function quote() {
  const n = Number($("#amt").value.replace(/,/g, ""));
  const val = mode === "inr" ? n : n * RATE.perGram;
  if (!(val >= 100)) return { err:"errMin" };
  if (val > 200000) return { err:"errMax" };
  const value = Math.round(val * 100) / 100, gst = Math.round(value * GST * 100) / 100;
  return { g: floor4(mode === "g" ? n : value / RATE.perGram), value, gst, total: value + gst };
}
function drawBuy() {
  $$("[data-mode]").forEach(b => b.setAttribute("aria-pressed", b.dataset.mode === mode));
  $("#amtL").textContent = t(mode === "inr" ? "amtInr" : "amtG");
  $("#unit").textContent = mode === "inr" ? "₹" : "g";
  $("#chips").innerHTML = (mode === "inr" ? [100,500,1000,5000] : [.5,1,2,5]).map(v => `<button type="button" class="chip" data-amt="${v}">${mode === "inr" ? inr(v) : v + " g"}</button>`).join("");
  const q = quote();
  $("#buyErr").textContent = q.err ? t(q.err) : "";
  $("#amt").setAttribute("aria-invalid", !!q.err);
  $("#quote").innerHTML = q.err ? rows([[t("youGet"), "–", "lead-row"]]) : rows([[t("youGet"), grams(q.g), "lead-row"], [t("value"), inr(q.value, 2)], [t("gst"), inr(q.gst, 2)], [t("total"), inr(q.total, 2), "sum"]]);
}
function sipNow() { const a = +$("#sipA").value, m = +$("#sipM").value, n = Math.round(PER_MONTH[freq] * m); return { a, m, n, total:a * n }; }
function drawSip() {
  const s = sipNow();
  $$("[data-freq]").forEach(b => b.setAttribute("aria-pressed", b.dataset.freq === freq));
  $("#sipAO").textContent = inr(s.a); $("#sipMO").textContent = t("months", { x:s.m });
  $("#sipG").textContent = grams(s.total / RATE.perGram);
  $("#sipT").textContent = t("sipTotal", { n:s.n.toLocaleString("en-IN"), x:inr(s.total) });
  $$("#sipForm input").forEach(i => i.style.setProperty("--p", (i.value - i.min) / (i.max - i.min) * 100 + "%"));
}
function drawShop() {
  $("#cats").innerHTML = Object.entries(CATS).map(([c, id]) => `<button data-cat="${c}" aria-pressed="${cat === c}">${img(id)}${t(c)}</button>`).join("");
  $("#prods").innerHTML = PRODUCTS.filter(p => cat === "all" || p.cat === cat).map(p => `<article><button class="pic" data-view="${p.id}" data-turn="${p.id}" aria-label="${t("view", { x:t(p.id) })}">${img(p.id)}${VIEWS[p.id] ? badge : ""}</button><h3>${t(p.id)}</h3><p>${p.k}K, ${p.g} g</p><div class="buyline"><strong>${inr(price(p))}</strong><button class="btn line sm" data-add="${p.id}" aria-label="${t("add")}: ${t(p.id)}">${t("add")}</button></div></article>`).join("");
}
function drawCart() {
  const L = cartLines(), n = L.reduce((a, l) => a + l.n, 0);
  $("#cartN").hidden = !n; $("#cartN").textContent = n;
  $("#cartBtn").setAttribute("aria-label", `${t("cart")} (${n})`);
  $("#cartBody").innerHTML = !n ? `<p>${t("cartEmpty")}</p><button class="btn line" data-goshop>${t("shop")}</button>` :
    L.map(({ p, n }) => `<div class="line-item">${img(p.id)}<div><b>${t(p.id)}</b><span>${inr(price(p) * n)}</span></div><div class="qty"><button data-q="-1" data-id="${p.id}" aria-label="−1 ${t(p.id)}">−</button><span>${n}</span><button data-q="1" data-id="${p.id}" aria-label="+1 ${t(p.id)}">+</button></div></div>`).join("") +
    `<dl>${rows([[t("total"), inr(cartTotal()), "sum"]])}</dl><button class="btn gold lg full" id="checkout">${t("checkout")}</button>`;
}
function drawSchemes() {
  $("#schemeList").innerHTML = SCHEMES.map(s => { const on = S.user && S.plans.some(p => p.id === s.id);
    return `<article><p class="mon">${t("months", { x:s.m })}</p><h3>${t(s.id)}</h3><p>${t(s.id + "d")}</p><p class="from">${t("perMonth", { x:inr(s.from) })}</p><button class="btn line" data-join="${s.id}" ${on ? "disabled" : ""}>${t(on ? "joined" : "join")}</button></article>`; }).join("");
}
const planName = p => p.id ? t(p.id) : t("sipName", { f:t(p.freq), x:inr(p.a) });
const txName = x => x.kind === "gold" ? `${t("tGold")}, ${grams(x.g)}` : `${t("tShop")}: ${x.items.map(i => `${t(i.id)} × ${i.n}`).join(", ")}`;
function drawVault() {
  if (!S.user) { $("#vault").innerHTML = `<h2>${t("outH")}</h2><p class="lead">${t("outP")}</p><button class="btn gold lg" data-signin>${t("signin")}</button>`; return; }
  const g = S.tx.reduce((a, x) => a + (x.kind === "gold" ? x.g : 0), 0);
  $("#vault").innerHTML = `<div class="vh"><h2>${t("vH")}</h2><button class="btn line sm" data-signin>${t("signout")}</button></div><div class="vgrid"><div><p>${t("vBal")}</p><p class="big">${grams(g)}</p><p>${t("vWorth", { x:inr(g * RATE.perGram, 2) })}</p></div>
    <div><h3>${t("vPlans")}</h3>${S.plans.length ? `<ul>${S.plans.map((p, i) => `<li><span><b>${planName(p)}</b><small>${t("months", { x:p.m })}</small></span><button class="btn line sm" data-stop="${i}" aria-label="${t("stop")}: ${planName(p)}">${t("stop")}</button></li>`).join("")}</ul>` : `<p>${t("noPlans")}</p>`}</div>
    <div><h3>${t("vHist")}</h3>${S.tx.length ? `<ul>${S.tx.map((x, i) => `<li><span><b>${txName(x)}</b><small>${day(x.at)}, ${inr(x.total, 2)}</small></span><button class="btn line sm" data-rcpt="${i}">${t("receipt")}</button></li>`).join("")}</ul>` : `<p>${t("noHist")}</p>`}</div></div>`;
}
function draw() {
  document.documentElement.lang = S.lang;
  document.documentElement.dataset.theme = S.theme === "dark" ? "dark" : "light";
  $$("[data-i18n]").forEach(e => e.textContent = t(e.dataset.i18n));
  $$("[data-label]").forEach(e => e.setAttribute("aria-label", t(e.dataset.label)));
  $$("[data-lang]").forEach(b => b.setAttribute("aria-pressed", b.dataset.lang === S.lang));
  $$("[data-rate]").forEach(e => e.textContent = inr(RATE.perGram, 2));
  $$("[data-date]").forEach(e => e.textContent = day(RATE.updated));
  $("#quick").innerHTML = [100,500,1000,5000].map(v => `<button data-quick="${v}"><b>${inr(v)}</b><span>${grams(v / RATE.perGram)}</span></button>`).join("");
  $("#alerts").textContent = t("alert1", { x:inr(RATE.perGram, 2) });
  $("#user").hidden = !S.user; $$("#sign, .nav-sign").forEach(b => b.textContent = t(S.user ? "signout" : "signin"));
  if (S.user) { $(".uname").textContent = S.user.name; $(".ava").textContent = [...S.user.name][0].toUpperCase(); $("#user").setAttribute("aria-label", `${S.user.name}, ${t("mygold")}`); }
  drawBuy(); drawSip(); drawShop(); drawCart(); drawSchemes(); drawVault();
}
const commit = () => { save(); draw(); };
let afterSign = null;
function askSignIn(then) { afterSign = then || null; closeMenu(); $("#nameErr").textContent = $("#phoneErr").textContent = ""; $("#signForm").reset(); $("#signDlg").showModal(); $("#uName").focus(); }
// Runs the action now, or after the person signs in.
function signedIn(action) { S.user ? action() : askSignIn(action); }
// Each phone number keeps its own gold, plans and payments in this browser.
function signOut() { S.saved = { ...S.saved, [S.user.phone]: { plans:S.plans, tx:S.tx } }; S.user = null; S.plans = []; S.tx = []; commit(); }
function mobile(v) { const n = v.replace(/[\s()-]/g, "").replace(/^(\+91|91(?=\d{10}$)|0)/, ""); return /^[6-9]\d{9}$/.test(n) ? n : null; }
function pay(p, list) { pending = p; $("#payBody").innerHTML = rows(list); $("#payDlg").showModal(); }
function receipt(x) {
  $("#receipt").innerHTML = `<h1>${t("brand")}</h1><h2>${t("rcpt")}</h2><dl>${rows([[t("no"), x.no], [t("date"), day(x.at)], [t("item"), txName(x)], ...(x.kind === "gold" ? [[t("value"), inr(x.value, 2)], [t("gst"), inr(x.gst, 2)]] : []), [t("totalPaid"), inr(x.total, 2), "sum"]])}</dl><p>${t("demoR")}</p>`;
  $("#rcptBody").innerHTML = $("#receipt").innerHTML.replace(/h2>/g, "h3>").replace(/h1>/g, "h2>");
  $("#printR").hidden = window.self !== window.top;   // printing is blocked inside another page
  $("#rcptDlg").showModal();
}
function closeMenu() { $("#nav").classList.remove("open"); $("#menu").setAttribute("aria-expanded", false); }
function closeAlerts() { $("#alerts").hidden = true; $("#bell").setAttribute("aria-expanded", false); }

document.addEventListener("click", e => {
  if (!e.target.closest(".pop-wrap")) closeAlerts();
  if (e.target.matches("dialog")) { e.target.close(); return; }
  if (e.target.closest("#nav a")) closeMenu();
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (d.lang) { S.lang = d.lang; commit(); }
  else if (b.id === "theme") { S.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; commit(); }
  else if (b.id === "menu") { b.setAttribute("aria-expanded", $("#nav").classList.toggle("open")); }
  else if (b.id === "bell") { const a = $("#alerts"); a.hidden = !a.hidden; b.setAttribute("aria-expanded", !a.hidden); }
  else if ("signin" in d) { S.user ? signOut() : askSignIn(); }
  else if (b.id === "cartBtn") $("#cartDlg").showModal();
  else if ("close" in d) b.closest("dialog").close();
  else if ("goshop" in d) { $("#cartDlg").close(); go("#shop"); }
  else if (d.quick) { mode = "inr"; $("#amt").value = d.quick; drawBuy(); go("#buy"); }
  else if (d.mode && d.mode !== mode) { const q = quote(); mode = d.mode; $("#amt").value = q.err ? "" : mode === "g" ? q.g : q.value; drawBuy(); }
  else if (d.amt) { $("#amt").value = d.amt; drawBuy(); }
  else if (d.freq) { freq = d.freq; drawSip(); }
  else if (d.cat) { cat = cat === d.cat ? "all" : d.cat; drawShop(); $(`[data-cat="${d.cat}"]`).focus({ preventScroll:true }); }
  else if (d.view) { const p = PRODUCTS.find(p => p.id === d.view);
    $("#viewBody").innerHTML = `<div class="stage3d" data-turn="${p.id}"${VIEWS[p.id] ? ` tabindex="0" role="slider" aria-label="${t("turn", { x:t(p.id) })}" aria-valuemin="0" aria-valuemax="359" aria-valuenow="0"` : ""}>${img(p.id)}${VIEWS[p.id] ? `<span class="hint">${badge}${t("drag")}</span>` : ""}</div><div class="vtext"><h2 id="viewH">${t(p.id)}</h2><p>${p.k}K, ${p.g} g</p><div class="buyline"><strong>${inr(price(p))}</strong><button class="btn gold" data-add="${p.id}">${t("add")}</button></div></div>`; $("#viewDlg").showModal(); showOff($("#viewBody .stage3d")); }
  else if (d.add) { if ($("#viewDlg").open) $("#viewDlg").close(); S.cart[d.add] = (S.cart[d.add] || 0) + 1; save(); drawCart(); toast(t("added", { x:t(d.add) })); }
  else if (d.q) { const n = S.cart[d.id] + +d.q; if (n > 0) S.cart[d.id] = n; else delete S.cart[d.id]; save(); drawCart(); ($(`[data-q="${d.q}"][data-id="${d.id}"]`) || $("#cartDlg [data-close]")).focus(); }
  else if (b.id === "checkout") { $("#cartDlg").close(); signedIn(() => { const items = cartLines().map(({ p, n }) => ({ id:p.id, n })); const total = cartTotal(); pay({ kind:"shop", items, total }, [[t("item"), items.map(i => `${t(i.id)} × ${i.n}`).join(", ")], [t("total"), inr(total, 2), "sum"]]); }); }
  else if (d.join) signedIn(() => { const s = SCHEMES.find(s => s.id === d.join); if (!S.plans.some(p => p.id === s.id)) S.plans.push({ id:s.id, a:s.from, m:s.m }); commit(); toast(t("schOn", { x:t(s.id) })); });
  else if (d.stop) { S.plans.splice(+d.stop, 1); commit(); toast(t("stopped")); }
  else if (d.rcpt) receipt(S.tx[+d.rcpt]);
  else if (b.id === "printR") window.print();
  else if (b.id === "payOk" && pending) {
    const x = { ...pending, at:new Date().toISOString(), no:"TG" + Date.now() }; pending = null;
    S.tx.unshift(x); if (x.kind === "shop") S.cart = {};
    $("#payDlg").close(); commit(); go("#mygold");
    toast(t("paid", { x: x.kind === "gold" ? t("inVault", { x:grams(x.g) }) : t("ordered") }));
  }
});
document.addEventListener("keydown", e => { if (e.key === "Escape") { closeMenu(); closeAlerts(); } });
$("#amt").addEventListener("input", drawBuy);
$("#sipForm").addEventListener("input", drawSip);
$("#buyForm").addEventListener("submit", e => { e.preventDefault(); const q = quote(); if (q.err) { drawBuy(); $("#amt").focus(); return; }
  signedIn(() => pay({ kind:"gold", ...q }, [[t("item"), `${t("tGold")}, ${grams(q.g)}`], [t("gst"), inr(q.gst, 2)], [t("total"), inr(q.total, 2), "sum"]])); });
$("#sipForm").addEventListener("submit", e => { e.preventDefault(); signedIn(() => { const s = sipNow(); S.plans.push({ freq, a:s.a, m:s.m }); commit(); go("#mygold"); toast(t("sipOn")); }); });
$("#signForm").addEventListener("submit", e => {
  e.preventDefault(); const name = $("#uName").value.trim().replace(/\s+/g, " "), phone = mobile($("#uPhone").value);
  $("#nameErr").textContent = name ? "" : t("nameErr"); $("#phoneErr").textContent = phone ? "" : t("phoneErr");
  $("#uName").setAttribute("aria-invalid", !name); $("#uPhone").setAttribute("aria-invalid", !phone);
  if (!name) return $("#uName").focus();
  if (!phone) return $("#uPhone").focus();
  const old = S.saved[phone] || { plans:[], tx:[] };
  S.user = { name, phone }; S.plans = [...S.plans, ...old.plans]; S.tx = [...S.tx, ...old.tx];
  $("#signDlg").close(); commit(); toast(t("hello", { x:name })); const next = afterSign; afterSign = null; next?.();
});

// ---------- Drag to rotate ----------
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const sheetUrl = id => `images/turn/${id}.webp`, sheets = {};
const loadSheet = id => sheets[id] ??= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = sheetUrl(id); });
async function turner(el) {   // puts the views over the still picture, once
  if (el.turner) return el.turner;
  const id = el.dataset.turn, n = VIEWS[id]; if (!n) return null;
  let pic; try { pic = await loadSheet(id); } catch { delete sheets[id]; return null; }
  if (el.turner) return el.turner;
  const cv = document.createElement("canvas"), side = pic.width / 5; cv.width = cv.height = side; el.append(cv);
  const c = cv.getContext("2d"); let shown = -1;
  const T = { pos:0, speed:0, raf:0, set(v) { T.pos = ((v % FULL) + FULL) % FULL; const f = Math.floor(T.pos) % n;
    if (f !== shown) { shown = f; c.drawImage(pic, f % 5 * side, Math.floor(f / 5) * side, side, side, 0, 0, side, side); }
    if (el.getAttribute("role") === "slider") el.setAttribute("aria-valuenow", Math.round(T.pos / FULL * 360) % 360); },
    stop() { cancelAnimationFrame(T.raf); },
    glide() { T.stop(); if (reduce.matches) return; const step = () => { T.speed *= .9; T.set(T.pos + T.speed); if (Math.abs(T.speed) > .02 && el.isConnected) T.raf = requestAnimationFrame(step); }; step(); } };
  T.set(0); return el.turner = T;
}
async function showOff(el) {   // one slow turn when the large view opens
  const T = await turner(el); if (!T || reduce.matches || el.dataset.held) return;
  const t0 = performance.now(), step = now => { const k = Math.min((now - t0) / 4500, 1); T.set(FULL * (1 - (1 - k) ** 2)); if (k < 1 && el.isConnected) T.raf = requestAnimationFrame(step); };
  T.raf = requestAnimationFrame(step);
}
let held = null, dragged = false;
document.addEventListener("pointerover", e => { const el = e.target.closest("[data-turn]"); if (el && VIEWS[el.dataset.turn]) loadSheet(el.dataset.turn).catch(() => delete sheets[el.dataset.turn]); });
document.addEventListener("pointerdown", e => {
  dragged = false; const el = e.target.closest("[data-turn]"); if (!el || e.button || !VIEWS[el.dataset.turn]) return;
  el.dataset.held = 1; held = { el, id:e.pointerId, x0:e.clientX, x:e.clientX }; el.turner?.stop(); turner(el);
});
document.addEventListener("pointermove", e => {
  if (!held || e.pointerId !== held.id) return;
  if (!dragged && Math.abs(e.clientX - held.x0) < 6) return;
  if (!dragged) { dragged = true; held.el.setPointerCapture(e.pointerId); held.el.classList.add("turning"); }
  const T = held.el.turner, dx = e.clientX - held.x; held.x = e.clientX; if (!T) return;
  T.speed = dx / held.el.clientWidth * FULL * .9; held.at = performance.now(); T.set(T.pos + T.speed);
});
const letGo = e => { if (!held || e.pointerId !== held.id) return; held.el.classList.remove("turning"); const T = held.el.turner; if (T && dragged && performance.now() - held.at < 80) T.glide(); held = null; };
document.addEventListener("pointerup", letGo); document.addEventListener("pointercancel", letGo);
document.addEventListener("click", e => { if (dragged) { dragged = false; if (e.target.closest("[data-turn]")) { e.stopPropagation(); e.preventDefault(); } } }, true);
document.addEventListener("dragstart", e => { if (e.target.closest("[data-turn]")) e.preventDefault(); });
document.addEventListener("keydown", e => { const d = { ArrowLeft:-1, ArrowRight:1 }[e.key], el = e.target.closest?.(".stage3d[data-turn]"); if (!d || !el) return; e.preventDefault(); el.dataset.held = 1; turner(el).then(T => { if (T) { T.stop(); T.set(T.pos + d); } }); });

// Highlight the nav link of the section in view.
const links = $$("#nav a");
function spy() {
  const at = links.filter(a => $(a.hash).getBoundingClientRect().top < innerHeight * .4).pop() || links[0];
  links.forEach(a => a === at ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
}
addEventListener("scroll", spy, { passive:true });
draw(); spy();

// Falling, spinning coins and glints on the cover behind the page.
(() => {
  const cv = $("#rain"), c = cv.getContext("2d"), sheet = new Image(), FRAMES = 16;
  const still = matchMedia("(prefers-reduced-motion: reduce)"), rnd = (a, b) => a + Math.random() * (b - a);
  let W, H, coins = [], glints = [], last = 0, raf = 0;
  const coin = top => { const z = Math.random(); return { x:rnd(0, W), y:top ? rnd(-H, -60) : rnd(-80, H), s:28 + z * 52, v:42 + z * 80, f:rnd(0, FRAMES), spin:rnd(7, 15), a:rnd(0, 6.28), sway:rnd(6, 20) }; };
  const glint = () => ({ x:rnd(0, W), y:rnd(0, H), s:rnd(5, 15), t:rnd(-2, 0), d:rnd(.8, 1.8) });
  function size() {
    const r = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    cv.width = W * r; cv.height = H * r; c.setTransform(r, 0, 0, r, 0, 0);
    const n = W < 700 ? 14 : 30; coins = Array.from({ length:n }, () => coin(!still.matches)).sort((a, b) => a.s - b.s); glints = Array.from({ length:n * 2 }, glint);
    if (still.matches) frame(0);
  }
  function frame(now) {
    const dt = Math.min((now - last) / 1000, .05); last = now; c.clearRect(0, 0, W, H);
    for (const p of coins) {
      p.y += p.v * dt; p.f = (p.f + p.spin * dt) % FRAMES; p.a += dt;
      if (p.y > H + 80) Object.assign(p, { y:-80, x:rnd(0, W) });
      c.globalAlpha = .6 + p.s / 200; c.drawImage(sheet, Math.floor(p.f) * 192, 0, 192, 192, p.x + Math.sin(p.a) * p.sway, p.y, p.s, p.s);
    }
    c.fillStyle = "#fffbe8";
    glints.forEach((g, i) => { g.t += dt; if (g.t > g.d) { glints[i] = glint(); return; } if (g.t < 0) return;
      const k = Math.sin(g.t / g.d * Math.PI), r = g.s * k; c.globalAlpha = k; c.beginPath();
      for (let j = 0; j < 8; j++) { const q = j % 2 ? r * .16 : r, a = j * Math.PI / 4; c.lineTo(g.x + Math.cos(a) * q, g.y + Math.sin(a) * q); } c.fill(); });
  }
  const loop = now => { frame(now); raf = requestAnimationFrame(loop); };
  const run = () => { cancelAnimationFrame(raf); if (still.matches) frame(last); else { last = performance.now(); raf = requestAnimationFrame(loop); } };
  sheet.onload = () => { size(); let w = innerWidth, h = innerHeight; addEventListener("resize", () => { if (innerWidth !== w || Math.abs(innerHeight - h) > 120) { w = innerWidth; h = innerHeight; size(); } }); still.addEventListener("change", run); run(); };
  sheet.src = "images/spin.webp";
})();
