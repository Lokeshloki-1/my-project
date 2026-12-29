// Demo data. Replace RATE with the value from your gold-rate API.
const RATE = { perGram: 11416.87, updated: "2026-12-28" };
const GST = 0.03;
const PRODUCTS = [
  { id:"p1", cat:"coin", g:1, k:24, making:.03 }, { id:"p15", cat:"chain", g:24, k:22, making:.15 },
  { id:"p10", cat:"ring", g:3.6, k:22, making:.16 }, { id:"p6", cat:"earring", g:6.5, k:22, making:.16 },
  { id:"p5", cat:"bangle", g:16, k:22, making:.12 }, { id:"p14", cat:"pendant", g:4.2, k:22, making:.15 },
  { id:"p9", cat:"coin", g:10, k:24, making:.02 }, { id:"p3", cat:"ring", g:3.2, k:22, making:.14 },
  { id:"p16", cat:"earring", g:5, k:22, making:.15 }, { id:"p11", cat:"chain", g:12, k:22, making:.1 },
  { id:"p7", cat:"pendant", g:2.8, k:22, making:.15 }, { id:"p12", cat:"bangle", g:14, k:22, making:.12 },
  { id:"p2", cat:"coin", g:5, k:24, making:.02 }, { id:"p13", cat:"earring", g:4.4, k:22, making:.14 },
  { id:"p4", cat:"chain", g:8, k:22, making:.1 }, { id:"p8", cat:"ring", g:2, k:22, making:.1 },
];
// Category -> product whose picture stands for it. Pictures are images/<product id>.webp
const CATS = { coin:"p1", ring:"p3", chain:"p4", bangle:"p5", earring:"p6", pendant:"p7" };
const SCHEMES = [{ id:"s1", from:1000, m:11 }, { id:"s2", from:2500, m:24 }, { id:"s3", from:500, m:60 }];
// Drag to rotate: number of views in images/turn/<id>.webp (5 per row) and how many make a full turn.
const VIEWS = { p1:30, p2:30, p3:15, p4:30, p5:30, p6:30, p7:30, p8:30, p9:30, p10:30, p11:30, p12:30, p13:30, p14:30, p15:30, p16:30 }, FULL = 30;

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const KEY = "thangam-gold";
const fresh = { lang:"en", theme:"", user:null, cart:{}, plans:[], tx:[], saved:{} };
let S;
try { S = { ...fresh, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { S = { ...fresh }; }
let cat = "all", mode = "inr", pending = null;

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage blocked: keep in memory */ } };
const t = (k, v = {}) => (I18N[S.lang][k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n]);
const inr = (n, d = 0) => "₹" + n.toLocaleString("en-IN", { minimumFractionDigits:d, maximumFractionDigits:d });
// Round down so we never show more gold than the money buys.
const floor4 = g => Math.floor(g * 1e4 + 1e-6) / 1e4;
const grams = g => floor4(g).toFixed(4) + " g";
const day = d => new Date(d).toLocaleDateString(S.lang === "ta" ? "ta-IN" : "en-GB", { day:"numeric", month:"short", year:"numeric" });
const price = p => Math.round(p.g * RATE.perGram * p.k / 24 * (1 + p.making) * (1 + GST));
// The parts of a product's price; they always add up to price(p).
function parts(p) { const gold = Math.round(p.g * RATE.perGram * p.k / 24), making = Math.round(gold * p.making); return { gold, making, gst:price(p) - gold - making }; }
const pct = p => Math.round(p.making * 100);
const rows = o => o.map(([k, v, c = ""]) => `<div class="${c}"><dt>${k}</dt><dd>${v}</dd></div>`).join("");
const img = id => `<img src="images/${id}.webp" width="840" height="840" alt="" loading="lazy">`;
const badge = `<svg class="turn" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12c0 2.2-4 4-9 4s-9-1.8-9-4 4-4 9-4c2.5 0 4.7.4 6.3 1.1M18.8 5.5l.3 3.9-3.9.6"/></svg>`;
const cartLines = () => PRODUCTS.filter(p => S.cart[p.id]).map(p => ({ p, n:S.cart[p.id] }));
const cartTotal = () => cartLines().reduce((a, { p, n }) => a + price(p) * n, 0);

let toastT;
function toast(m) { const e = $("#toast"); e.textContent = m; e.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove("on"), 3500); }
function go(id) { $(id).scrollIntoView(); }
// Highlight the menu link of the section in view.
const links = $$("#nav a");
function spy() {
  const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
  const at = end && scrollY > 0 ? links.at(-1) : links.filter(a => $(a.hash).getBoundingClientRect().top < innerHeight * .4).pop() || links[0];
  links.forEach(a => a === at ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
}
addEventListener("scroll", spy, { passive:true });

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
function drawShop() {
  $$(".cats").forEach(e => e.innerHTML = Object.entries(CATS).map(([c, id]) => `<button data-cat="${c}" aria-pressed="${cat === c}">${img(id)}${t(c)}</button>`).join(""));
  $("#allP").hidden = cat === "all";
  $("#prods").innerHTML = PRODUCTS.filter(p => cat === "all" || p.cat === cat).map(p => `<article><button class="pic" data-view="${p.id}" data-turn="${p.id}" aria-label="${t("view", { x:t(p.id) })}">${img(p.id)}${VIEWS[p.id] ? badge : ""}</button><h3>${t(p.id)}</h3><p class="desc">${t(p.id + "d")}</p><p>${p.k}K, ${p.g} g, ${t("makeTag", { x:pct(p) })}</p><div class="buyline"><strong>${inr(price(p))}</strong><button class="btn gold sm" data-add="${p.id}"></button></div></article>`).join("");
  drawAdds();
}
// "Add to cart" turns into "In cart: 2" once a piece is in the cart.
function drawAdds() { $$("#prods [data-add]").forEach(b => { const n = S.cart[b.dataset.add]; b.textContent = n ? t("inCart", { x:n }) : t("add"); b.classList.toggle("has", !!n); b.setAttribute("aria-label", `${t("add")}: ${t(b.dataset.add)}${n ? ` (${n})` : ""}`); }); }
function drawCart() {
  drawAdds();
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
// SIPs saved before the SIP section was removed still show in the wallet.
const planName = p => p.id ? t(p.id) : t("sipName", { f:t(p.freq), x:inr(p.a) });
const txName = x => x.kind === "gold" ? `${t("tGold")}, ${grams(x.g)}` : `${t("tShop")}: ${x.items.map(i => `${t(i.id)} × ${i.n}`).join(", ")}`;
// All gold this person bought: saved 24K gold plus the pieces from the shop, counted from their payments.
function holdings() {
  const saved = S.tx.reduce((a, x) => a + (x.kind === "gold" ? x.g : 0), 0), n = {};
  S.tx.forEach(x => x.items?.forEach(i => n[i.id] = (n[i.id] || 0) + i.n));
  const pieces = PRODUCTS.filter(p => n[p.id]).map(p => ({ p, n:n[p.id], g:p.g * n[p.id] })), worn = pieces.reduce((a, x) => a + x.g, 0);
  // Worth counts only the gold: 22K holds 22 parts of pure gold in 24.
  return { saved, pieces, worn, total:saved + worn, worth:pieces.reduce((a, x) => a + x.g * x.p.k / 24, saved) * RATE.perGram };
}
function drawVault() {
  if (!S.user) { $("#vault").innerHTML = `<h2>${t("outH")}</h2><p class="lead">${t("outP")}</p><button class="btn gold lg" data-signin>${t("signin")}</button>`; return; }
  const h = holdings();
  $("#vault").innerHTML = `<div class="vh"><h2>${t("vH")}</h2><button class="btn line sm" data-signin>${t("signout")}</button></div><div class="vgrid"><div><p>${t("vBal")}</p><p class="big">${grams(h.total)}</p><p>${t("vWorth", { x:inr(h.worth, 2) })}</p><dl>${rows([[t("vSaved"), grams(h.saved)], [t("vWorn"), grams(h.worn)]])}</dl></div>
    <div><h3>${t("vPlans")}</h3>${S.plans.length ? `<ul>${S.plans.map((p, i) => `<li><span><b>${planName(p)}</b><small>${t("months", { x:p.m })}</small></span><button class="btn line sm" data-stop="${i}" aria-label="${t("stop")}: ${planName(p)}">${t("stop")}</button></li>`).join("")}</ul>` : `<p>${t("noPlans")}</p>`}</div>
    <div><h3>${t("vHist")}</h3>${S.tx.length ? `<ul>${S.tx.map((x, i) => `<li><span><b>${txName(x)}</b><small>${day(x.at)}, ${inr(x.total, 2)}</small></span><button class="btn line sm" data-rcpt="${i}">${t("receipt")}</button></li>`).join("")}</ul>` : `<p>${t("noHist")}</p>`}</div></div>
    ${h.pieces.length ? `<h3 class="ownh">${t("vPieces")}</h3><ul class="own">${h.pieces.map(({ p, n, g }) => `<li>${img(p.id)}<span><b>${t(p.id)}${n > 1 ? ` × ${n}` : ""}</b><small>${p.k}K, ${+g.toFixed(2)} g</small></span></li>`).join("")}</ul>` : ""}`;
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
  drawBuy(); drawShop(); drawCart(); drawSchemes(); drawVault();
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
function closeMenu() { $("#nav").classList.remove("open"); $("#menu").setAttribute("aria-expanded", false); }
function closeAlerts() { $("#alerts").hidden = true; $("#bell").setAttribute("aria-expanded", false); }

document.addEventListener("click", e => {
  if (!e.target.closest(".pop-wrap")) closeAlerts();
  if (e.target.matches("dialog")) { e.target.close(); return; }
  if (e.target.closest(".skip")) { e.preventDefault(); $("#main").focus(); return; }
  const link = e.target.closest("a[href^='#']");
  if (link) { closeMenu(); if (link.hash === "#shop" && cat !== "all") { cat = "all"; drawShop(); } }
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (d.lang) { S.lang = d.lang; commit(); }
  else if (b.id === "theme") { S.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; commit(); }
  else if (b.id === "menu") { b.setAttribute("aria-expanded", $("#nav").classList.toggle("open")); }
  else if (b.id === "bell") { const a = $("#alerts"); a.hidden = !a.hidden; b.setAttribute("aria-expanded", !a.hidden); }
  else if ("signin" in d) { S.user ? signOut() : askSignIn(); }
  else if (b.id === "cartBtn") $("#cartDlg").showModal();
  else if ("close" in d) b.closest("dialog").close();
  else if ("goshop" in d) { $("#cartDlg").close(); cat = "all"; drawShop(); go("#shop"); }
  else if (d.quick) { mode = "inr"; $("#amt").value = d.quick; drawBuy(); go("#buy"); }
  else if (d.mode && d.mode !== mode) { const q = quote(); mode = d.mode; $("#amt").value = q.err ? "" : mode === "g" ? q.g : q.value; drawBuy(); }
  else if (d.amt) { $("#amt").value = d.amt; drawBuy(); }
  else if (b.id === "allP") { cat = "all"; drawShop(); }
  else if (d.cat) { cat = cat === d.cat ? "all" : d.cat; drawShop(); $(`#shop [data-cat="${d.cat}"]`).focus({ preventScroll:true }); }
  else if (d.view) { const p = PRODUCTS.find(p => p.id === d.view), b3 = parts(p);
    $("#viewBody").innerHTML = `<div class="stage3d" data-turn="${p.id}"${VIEWS[p.id] ? ` tabindex="0" role="slider" aria-label="${t("turn", { x:t(p.id) })}" aria-valuemin="0" aria-valuemax="359" aria-valuenow="0"` : ""}>${img(p.id)}${VIEWS[p.id] ? `<span class="hint">${badge}${t("drag")}</span>` : ""}</div><div class="vtext"><h2 id="viewH">${t(p.id)}</h2><p>${t(p.id + "d")}</p><h3>${t("breakup")}</h3><dl>${rows([[t("goldV", { g:p.g, k:p.k }), inr(b3.gold)], [t("making", { x:pct(p) }), inr(b3.making)], [t("gst"), inr(b3.gst)], [t("price"), inr(price(p)), "sum"]])}</dl><button class="btn gold lg full" data-add="${p.id}">${t("add")}</button></div>`; $("#viewDlg").showModal(); if (VIEWS[p.id]) loadSheet(p.id).catch(() => {}); }
  else if (d.add) { if ($("#viewDlg").open) $("#viewDlg").close(); S.cart[d.add] = (S.cart[d.add] || 0) + 1; save(); drawCart(); toast(t("added", { x:t(d.add) })); }
  else if (d.q) { const n = S.cart[d.id] + +d.q; if (n > 0) S.cart[d.id] = n; else delete S.cart[d.id]; save(); drawCart(); ($(`[data-q="${d.q}"][data-id="${d.id}"]`) || $("#cartDlg [data-close]")).focus(); }
  else if (b.id === "checkout") { $("#cartDlg").close(); signedIn(() => { const items = cartLines().map(({ p, n }) => ({ id:p.id, n, each:price(p) })); const total = cartTotal(); pay({ kind:"shop", items, total, g:cartLines().reduce((a, { p, n }) => a + p.g * n, 0) }, [[t("item"), items.map(i => `${t(i.id)} × ${i.n}`).join(", ")], [t("total"), inr(total, 2), "sum"]]); }); }
  else if (d.join) signedIn(() => { const s = SCHEMES.find(s => s.id === d.join); if (!S.plans.some(p => p.id === s.id)) S.plans.push({ id:s.id, a:s.from, m:s.m }); commit(); toast(t("schOn", { x:t(s.id) })); });
  else if (d.stop) { S.plans.splice(+d.stop, 1); commit(); toast(t("stopped")); }
  else if (d.rcpt) receipt(S.tx[+d.rcpt]);
  else if (b.id === "saveR") saveReceipt();
  else if (b.id === "payOk" && pending) {
    const x = { ...pending, at:new Date().toISOString(), no:"TG" + Date.now(), by:S.user }; pending = null;
    S.tx.unshift(x); if (x.kind === "shop") S.cart = {};
    $("#payDlg").close(); commit(); go("#mygold");
    receipt(x);
    toast(t("paid", { x: t("inVault", { x:grams(x.g) }) }));
  }
});
document.addEventListener("keydown", e => { if (e.key === "Escape") { closeMenu(); closeAlerts(); } });
$("#amt").addEventListener("input", drawBuy);
$("#buyForm").addEventListener("submit", e => { e.preventDefault(); const q = quote(); if (q.err) { drawBuy(); $("#amt").focus(); return; }
  signedIn(() => pay({ kind:"gold", ...q, rate:RATE.perGram }, [[t("item"), `${t("tGold")}, ${grams(q.g)}`], [t("gst"), inr(q.gst, 2)], [t("total"), inr(q.total, 2), "sum"]])); });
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
const sheetUrl = id => `images/turn/${id}.webp`, sheets = {};
const loadSheet = id => sheets[id] ??= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = sheetUrl(id); });
async function turner(el) {   // puts the views over the still picture, once
  if (el.turner) return el.turner;
  const id = el.dataset.turn, n = VIEWS[id]; if (!n) return null;
  let pic; try { pic = await loadSheet(id); } catch { sheets[id] = undefined; return null; }
  if (el.turner) return el.turner;
  const cv = document.createElement("canvas"), side = pic.width / 5; cv.width = cv.height = side; el.append(cv);
  const c = cv.getContext("2d"); let shown = -1;
  const T = { pos:0, set(v) { T.pos = ((v % FULL) + FULL) % FULL; const f = Math.floor(T.pos) % n;
    if (f !== shown) { shown = f; c.drawImage(pic, f % 5 * side, Math.floor(f / 5) * side, side, side, 0, 0, side, side); }
    if (el.getAttribute("role") === "slider") el.setAttribute("aria-valuenow", Math.round(T.pos / FULL * 360) % 360); } };
  T.set(0); return el.turner = T;
}
let held = null, dragged = false;
document.addEventListener("pointerover", e => { const el = e.target.closest("[data-turn]"); if (el && VIEWS[el.dataset.turn]) loadSheet(el.dataset.turn).catch(() => {}); });
document.addEventListener("pointerdown", e => {
  dragged = false; const el = e.target.closest("[data-turn]"); if (!el || e.button || !VIEWS[el.dataset.turn]) return;
  held = { el, id:e.pointerId, x0:e.clientX, x:e.clientX }; turner(el);
});
document.addEventListener("pointermove", e => {
  if (!held || e.pointerId !== held.id) return;
  if (!dragged && Math.abs(e.clientX - held.x0) < 6) return;
  if (!dragged) { dragged = true; held.el.setPointerCapture(e.pointerId); held.el.classList.add("turning"); }
  const T = held.el.turner, dx = e.clientX - held.x; held.x = e.clientX; if (!T) return;
  T.set(T.pos + dx / held.el.clientWidth * FULL * 1.3);
});
const letGo = e => { if (!held || e.pointerId !== held.id) return; held.el.classList.remove("turning"); held = null; };
document.addEventListener("pointerup", letGo); document.addEventListener("pointercancel", letGo);
document.addEventListener("click", e => { if (dragged) { dragged = false; if (e.target.closest("[data-turn]")) { e.stopPropagation(); e.preventDefault(); } } }, true);
document.addEventListener("dragstart", e => { if (e.target.closest("[data-turn]")) e.preventDefault(); });
document.addEventListener("keydown", e => { const d = { ArrowLeft:-1, ArrowRight:1 }[e.key], el = e.target.closest?.(".stage3d[data-turn]"); if (!d || !el) return; e.preventDefault(); turner(el).then(T => T?.set(T.pos + d)); });

// A band of light crosses the pictures once, when the shop first comes into view.
new IntersectionObserver((seen, eye) => { if (seen.some(x => x.isIntersecting)) { $("#prods").classList.add("shine"); eye.disconnect(); setTimeout(() => $("#prods").classList.remove("shine"), 3000); } }, { threshold:.15 }).observe($("#prods"));

draw(); spy();
if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior:"instant" });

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
