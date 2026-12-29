// The receipt: drawn once on a canvas, shown on screen and saved as a PDF, so both always match.
// Drawing it lets the browser shape Tamil text correctly, which simple PDF text cannot do.
const RC = { w:420, pad:30, scale:3, green:"#0b4a38", gold:"#f6d27a", ink:"#17322a", mute:"#5f6656", line:"#dcc58c", paper:"#fffdf6" };
const RF = { sans:"Inter, Tamil, sans-serif", serif:"Fraunces, Tamil, serif" };

// Shop orders saved before prices were kept show line prices only when they still match the total paid.
function receiptLines(x) {
  if (x.kind === "gold") return [{ name:t("tGold"), sub:grams(x.g) + (x.rate ? `, ${t("rateAt", { x:inr(x.rate, 2) })}` : ""), sum:x.value }];
  const all = x.items.map(i => ({ p:PRODUCTS.find(p => p.id === i.id), n:i.n, each:i.each }));
  const now = all.every(l => l.p) && all.reduce((a, l) => a + price(l.p) * l.n, 0) === x.total;
  return x.items.map((i, k) => { const { p, n, each } = all[k], one = each ?? (now ? price(p) : null);
    return { name:t(i.id), sub:`${p ? `${p.k}K, ${p.g} g ` : ""}× ${n}`, sum:one === null ? null : one * n }; });
}
function receiptFacts(x) {
  const by = x.by || S.user || {};
  return [[t("no"), x.no], [t("date"), new Date(x.at).toLocaleString(S.lang === "ta" ? "ta-IN" : "en-GB", { day:"numeric", month:"short", year:"numeric", hour:"numeric", minute:"2-digit", hour12:true })],
    ...(by.name ? [[t("name"), by.name], [t("phone"), `+91 ${by.phone}`]] : []), [t("paidBy"), t("demoUpi")]];
}

function drawReceipt(cv, x) {
  const c = cv.getContext("2d"), { w, pad } = RC, right = w - pad, inner = w - pad * 2;
  const font = (size, weight = 400, face = "sans") => c.font = `${weight} ${size}px ${RF[face]}`;
  const wrap = (s, max) => { const out = [""]; for (const word of String(s).split(" ")) { const next = (out.at(-1) + " " + word).trim(); if (c.measureText(next).width > max && out.at(-1)) out.push(word); else out[out.length - 1] = next; }
    return out.map(l => { if (c.measureText(l).width <= max) return l; let k = [...l]; while (k.length && c.measureText(k.join("") + "…").width > max) k.pop(); return k.join("") + "…"; }); };
  const text = (s, X, Y, color, align = "left") => { c.fillStyle = color; c.textAlign = align; c.fillText(s, X, Y); };
  const rule = (y, dash = []) => { c.strokeStyle = RC.line; c.lineWidth = 1; c.setLineDash(dash); c.beginPath(); c.moveTo(pad, y); c.lineTo(right, y); c.stroke(); c.setLineDash([]); };

  // Runs twice: first to measure the height, then to draw.
  function paint(H) {
    if (H) { c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, H - 9); for (let i = 28; i > 0; i--) { c.lineTo((i - .5) * w / 28, H); c.lineTo((i - 1) * w / 28, H - 9); } c.closePath(); c.fillStyle = RC.paper; c.fill(); }
    c.fillStyle = RC.green; c.fillRect(0, 0, w, 92); c.fillStyle = "#d4a21c"; c.fillRect(0, 92, w, 3);
    c.beginPath(); c.arc(pad + 21, 46, 21, 0, 7); c.fillStyle = "#c6940f"; c.fill(); c.beginPath(); c.arc(pad + 21, 46, 17, 0, 7); c.strokeStyle = "#fff3cf"; c.lineWidth = 1.5; c.stroke();
    font(19, 700); text("த", pad + 21, 53, "#fff", "center");
    font(23, 700, "serif"); text(t("brand"), pad + 56, 44, RC.gold); font(12.5); text(t("rcpt"), pad + 56, 65, "#e3ecd9");
    let y = 124;
    for (const [k, v] of receiptFacts(x)) { font(12.5); const kw = c.measureText(k).width; text(k, pad, y, RC.mute); font(12.5, 600); const L = wrap(v, inner - kw - 16); L.forEach((l, i) => text(l, right, y + i * 17, RC.ink, "right")); y += L.length * 17 + 6; }
    y += 2; rule(y); y += 24;
    for (const l of receiptLines(x)) {
      font(14, 600); const L = wrap(l.name, inner - 120); L.forEach((s, i) => text(s, pad, y + i * 18, RC.ink));
      if (l.sum !== null) text(inr(l.sum, 2), right, y, RC.ink, "right");
      y += L.length * 18; font(12); for (const s of wrap(l.sub, inner - 100)) { text(s, pad, y, RC.mute); y += 16; } y += 12;
    }
    if (x.kind === "gold") { font(12.5); text(t("gst"), pad, y, RC.mute); text(inr(x.gst, 2), right, y, RC.ink, "right"); y += 16; }
    else { font(12); for (const s of wrap(t("rcIncl"), inner)) { text(s, pad, y, RC.mute); y += 16; } }
    y += 2; rule(y, [4, 4]); y += 33;
    font(15, 700); text(t("totalPaid"), pad, y, RC.ink); font(25, 700, "serif"); text(inr(x.total, 2), right, y + 2, "#855c05", "right");
    y += 24; rule(y, [4, 4]); y += 26;
    font(12); for (const s of wrap(t("demoR"), inner)) { text(s, w / 2, y, RC.mute, "center"); y += 17; }
    return Math.ceil(y + 18);
  }
  const H = paint(0);
  cv.width = w * RC.scale; cv.height = H * RC.scale; c.setTransform(RC.scale, 0, 0, RC.scale, 0, 0); paint(H);
  cv.setAttribute("aria-label", [t("rcpt"), ...receiptFacts(x).map(f => f.join(": ")), ...receiptLines(x).map(l => `${l.name} ${l.sub}${l.sum === null ? "" : `, ${inr(l.sum, 2)}`}`), `${t("totalPaid")}: ${inr(x.total, 2)}`, t("demoR")].join(". "));
}

// A one-page PDF that holds the picture of the receipt.
function receiptPdf(cv) {
  const flat = document.createElement("canvas"); flat.width = cv.width; flat.height = cv.height;
  const c = flat.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, flat.width, flat.height); c.drawImage(cv, 0, 0);
  const jpg = Uint8Array.from(atob(flat.toDataURL("image/jpeg", .93).split(",")[1]), ch => ch.charCodeAt(0));
  const w = cv.width / RC.scale, h = cv.height / RC.scale, draw = `q ${w} 0 0 ${h} 0 0 cm /R Do Q`;
  const enc = new TextEncoder(), out = [], at = []; let size = 0;
  const put = d => { const b = typeof d === "string" ? enc.encode(d) : d; out.push(b); size += b.length; };
  const obj = (n, ...d) => { at[n] = size; put(`${n} 0 obj\n`); d.forEach(put); put("\nendobj\n"); };
  put("%PDF-1.4\n");
  obj(1, "<</Type/Catalog/Pages 2 0 R>>"); obj(2, "<</Type/Pages/Kids[3 0 R]/Count 1>>");
  obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</XObject<</R 5 0 R>>>>/Contents 4 0 R>>`);
  obj(4, `<</Length ${draw.length}>>stream\n${draw}\nendstream`);
  obj(5, `<</Type/XObject/Subtype/Image/Width ${cv.width}/Height ${cv.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>stream\n`, jpg, "\nendstream");
  const xref = size; put(`xref\n0 6\n0000000000 65535 f \n${at.slice(1).map(n => String(n).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(out, { type:"application/pdf" });
}

// On claude.ai a page may save files only through this helper; on a normal website it does not exist.
const hosted = window.claude?.use ? window.claude.use("downloads").catch(() => null) : null;
hosted?.then(d => { if (!d) $("#saveR").hidden = true; });

let shown = null;
async function receipt(x) {
  shown = x; const cv = $("#rcptPic"); drawReceipt(cv, x); $("#rcptDlg").showModal(); $("#rcptDlg").scrollTop = 0;
  const all = "0₹ " + Object.values(I18N[S.lang]).join("");   // draw again once the lettering has loaded
  try { await Promise.all([`400 12px ${RF.sans}`, `600 12px ${RF.sans}`, `700 12px ${RF.sans}`, `700 12px ${RF.serif}`].map(f => document.fonts.load(f, all + "த"))); } catch { /* keep the fallback lettering */ }
  if (shown === x) drawReceipt(cv, x);
}
async function saveReceipt() {
  const data = receiptPdf($("#rcptPic")), filename = `Thangam-Gold-receipt-${shown.no}.pdf`;
  if (hosted) {
    const d = await hosted; if (!d) return toast(t("saveNo"));
    try { await d.save({ filename, data }); toast(t("saved")); }
    catch (e) { if (e?.code !== "declined") toast(t(e?.code === "rate_limited" ? "saveWait" : "saveNo")); }
    return;
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); toast(t("saved"));
}
