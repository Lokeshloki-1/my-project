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
const PER_MONTH = { daily: 365/12, weekly: 52/12, monthly: 1 };

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const KEY = "thangam-gold";
const fresh = { lang:"en", theme:"", signedIn:true, cart:{}, plans:[], tx:[] };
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
  $("#prods").innerHTML = PRODUCTS.filter(p => cat === "all" || p.cat === cat).map(p => `<article><button class="pic" data-view="${p.id}" aria-label="${t("view", { x:t(p.id) })}">${img(p.id)}</button><h3>${t(p.id)}</h3><p>${p.k}K, ${p.g} g</p><div class="buyline"><strong>${inr(price(p))}</strong><button class="btn line sm" data-add="${p.id}" aria-label="${t("add")}: ${t(p.id)}">${t("add")}</button></div></article>`).join("");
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
  $("#schemeList").innerHTML = SCHEMES.map(s => { const on = S.signedIn && S.plans.some(p => p.id === s.id);
    return `<article><p class="mon">${t("months", { x:s.m })}</p><h3>${t(s.id)}</h3><p>${t(s.id + "d")}</p><p class="from">${t("perMonth", { x:inr(s.from) })}</p><button class="btn line" data-join="${s.id}" ${on ? "disabled" : ""}>${t(on ? "joined" : "join")}</button></article>`; }).join("");
}
const planName = p => p.id ? t(p.id) : t("sipName", { f:t(p.freq), x:inr(p.a) });
const txName = x => x.kind === "gold" ? `${t("tGold")}, ${grams(x.g)}` : `${t("tShop")}: ${x.items.map(i => `${t(i.id)} × ${i.n}`).join(", ")}`;
function drawVault() {
  if (!S.signedIn) { $("#vault").innerHTML = `<h2>${t("outH")}</h2><p class="lead">${t("outP")}</p><button class="btn gold lg" data-signin>${t("signin")}</button>`; return; }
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
  $("#user").hidden = !S.signedIn; $("#sign").textContent = t(S.signedIn ? "signout" : "signin");
  drawBuy(); drawSip(); drawShop(); drawCart(); drawSchemes(); drawVault();
}
const commit = () => { save(); draw(); };
function needSignIn() { if (S.signedIn) return false; toast(t("outH")); go("#mygold"); return true; }
function pay(p, list) { pending = p; $("#payBody").innerHTML = rows(list); $("#payDlg").showModal(); }
function receipt(x) {
  $("#receipt").innerHTML = `<h1>${t("brand")}</h1><h2>${t("rcpt")}</h2><dl>${rows([[t("no"), x.no], [t("date"), day(x.at)], [t("item"), txName(x)], ...(x.kind === "gold" ? [[t("value"), inr(x.value, 2)], [t("gst"), inr(x.gst, 2)]] : []), [t("totalPaid"), inr(x.total, 2), "sum"]])}</dl><p>${t("demoR")}</p>`;
  window.print();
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
  else if (b.id === "sign" || "signin" in d) { S.signedIn = !S.signedIn; commit(); }
  else if (b.id === "cartBtn") $("#cartDlg").showModal();
  else if ("close" in d) b.closest("dialog").close();
  else if ("goshop" in d) { $("#cartDlg").close(); go("#shop"); }
  else if (d.quick) { mode = "inr"; $("#amt").value = d.quick; drawBuy(); go("#buy"); }
  else if (d.mode && d.mode !== mode) { const q = quote(); mode = d.mode; $("#amt").value = q.err ? "" : mode === "g" ? q.g : q.value; drawBuy(); }
  else if (d.amt) { $("#amt").value = d.amt; drawBuy(); }
  else if (d.freq) { freq = d.freq; drawSip(); }
  else if (d.cat) { cat = cat === d.cat ? "all" : d.cat; drawShop(); $(`[data-cat="${d.cat}"]`).focus({ preventScroll:true }); }
  else if (d.view) { const p = PRODUCTS.find(p => p.id === d.view);
    $("#viewBody").innerHTML = `${img(p.id)}<div class="vtext"><h2 id="viewH">${t(p.id)}</h2><p>${p.k}K, ${p.g} g</p><div class="buyline"><strong>${inr(price(p))}</strong><button class="btn gold" data-add="${p.id}">${t("add")}</button></div></div>`; $("#viewDlg").showModal(); }
  else if (d.add) { if ($("#viewDlg").open) $("#viewDlg").close(); S.cart[d.add] = (S.cart[d.add] || 0) + 1; save(); drawCart(); toast(t("added", { x:t(d.add) })); }
  else if (d.q) { const n = S.cart[d.id] + +d.q; if (n > 0) S.cart[d.id] = n; else delete S.cart[d.id]; save(); drawCart(); ($(`[data-q="${d.q}"][data-id="${d.id}"]`) || $("#cartDlg [data-close]")).focus(); }
  else if (b.id === "checkout") { $("#cartDlg").close(); if (needSignIn()) return; const items = cartLines().map(({ p, n }) => ({ id:p.id, n })); const total = cartTotal(); pay({ kind:"shop", items, total }, [[t("item"), items.map(i => `${t(i.id)} × ${i.n}`).join(", ")], [t("total"), inr(total, 2), "sum"]]); }
  else if (d.join) { if (needSignIn()) return; const s = SCHEMES.find(s => s.id === d.join); S.plans.push({ id:s.id, a:s.from, m:s.m }); commit(); toast(t("schOn", { x:t(s.id) })); }
  else if (d.stop) { S.plans.splice(+d.stop, 1); commit(); toast(t("stopped")); }
  else if (d.rcpt) receipt(S.tx[+d.rcpt]);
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
$("#buyForm").addEventListener("submit", e => { e.preventDefault(); const q = quote(); if (q.err) { drawBuy(); $("#amt").focus(); return; } if (needSignIn()) return;
  pay({ kind:"gold", ...q }, [[t("item"), `${t("tGold")}, ${grams(q.g)}`], [t("gst"), inr(q.gst, 2)], [t("total"), inr(q.total, 2), "sum"]]); });
$("#sipForm").addEventListener("submit", e => { e.preventDefault(); if (needSignIn()) return; const s = sipNow(); S.plans.push({ freq, a:s.a, m:s.m }); commit(); go("#mygold"); toast(t("sipOn")); });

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
  const coin = top => { const z = Math.random(); return { x:rnd(0, W), y:top ? -80 : rnd(-80, H), s:26 + z * 44, v:22 + z * 46, f:rnd(0, FRAMES), spin:rnd(7, 15), a:rnd(0, 6.28), sway:rnd(6, 20) }; };
  const glint = () => ({ x:rnd(0, W), y:rnd(0, H), s:rnd(5, 15), t:rnd(-2, 0), d:rnd(.8, 1.8) });
  function size() {
    const r = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    cv.width = W * r; cv.height = H * r; c.setTransform(r, 0, 0, r, 0, 0);
    const n = W < 700 ? 9 : 18; coins = Array.from({ length:n }, () => coin()).sort((a, b) => a.s - b.s); glints = Array.from({ length:n * 2 }, glint);
    if (still.matches) frame(0);
  }
  function frame(now) {
    const dt = Math.min((now - last) / 1000, .05); last = now; c.clearRect(0, 0, W, H);
    for (const p of coins) {
      p.y += p.v * dt; p.f = (p.f + p.spin * dt) % FRAMES; p.a += dt;
      if (p.y > H + 80) Object.assign(p, { y:-80, x:rnd(0, W) });
      c.globalAlpha = .45 + p.s / 130; c.drawImage(sheet, Math.floor(p.f) * 192, 0, 192, 192, p.x + Math.sin(p.a) * p.sway, p.y, p.s, p.s);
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
