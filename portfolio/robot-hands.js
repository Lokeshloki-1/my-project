/* Gesture control: the camera sees your hands and your body, and he follows them. It runs on this device: no picture is kept or sent.
   The hand reader in hands/ is MediaPipe Tasks Vision 0.10.21 with its gesture model and its small pose model, by Google (Apache License 2.0, see hands/LICENSE).

   It comes when he stands and has said "Open gesture control", or when you say it, and goes by itself after 40 seconds (LASTS), or when you say "gesture control off", press its button or call Lucy; "gesture control on" brings it back. Anyone can come before the camera: with several people he follows the one who is nearest. He copies you as in a mirror: arms, hands, fingers, head, how you lean and turn, and your legs when the camera sees them;
                                     close either hand and open it: his hand on that side shoots; close both and open them together: light streams from both his palms, and goes where you move your hands, until you close or lower one; thumb and first finger together: you pick him up, carry him and put him down anywhere; the same with both hands, apart or together: his size; a finger heart: the burned chat box comes back; two fingers (V): the mask; your hand held on your chest: his colour; both arms hanging straight down with both palms to the floor, held for a second: he lifts off.
                                     If only your hands are seen: an open palm lifts his hand on that side, and both palms zoom */
(() => {
  const boot = document.getElementById("boot"), DO = window.ROBOT_HANDS; if (!boot || !DO) return;      // DO: what the hands can do, from preloader.js
  const make = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };
  const box = make("div", "hands"), video = make("video", "hands__v"), note = make("p", "hands__s"), btn = make("button", "hands__b", "Gesture control");
  btn.type = "button"; btn.setAttribute("aria-pressed", "false"); note.setAttribute("role", "status"); video.muted = video.playsInline = true; box.append(video, note, btn); boot.append(box);
  let back = false, reader = null, poser = null, crowd = null,      // poser reads one body, crowd up to three, at more cost
    stream = null, on = false, run = 0;
  const say = (s) => { if (note.textContent !== s) note.textContent = s; };

  function stop(why = "") {
    on = false; run++; if (stream) for (const t of stream.getTracks()) t.stop(); stream = null; video.srcObject = null;
    box.classList.remove("on"); btn.textContent = "Gesture control"; btn.setAttribute("aria-pressed", "false"); btn.disabled = false; say(why); forget();
  }
  // the reader is big (23 MB): it is fetched while he still hangs, so that the camera works at once when he stands
  const at = (n) => new URL("hands/" + n, document.baseURI).href, stock = {};
  const get = (n) => (stock[n] = stock[n] || fetch(at(n)).then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then((b) => new Uint8Array(b)).catch(() => { delete stock[n]; return null; }));
  const early = () => setTimeout(async () => { if (!/^http/.test(location.protocol) || reader) return; import(at("vision.js")).catch(() => {}); await fetch(at("vision_wasm_internal.wasm")).then((r) => r.arrayBuffer()).catch(() => {}); await get("model.bin"); await get("pose.bin"); }, 1500);
  if (document.readyState === "complete") early(); else addEventListener("load", early);
  const model = async (n) => { const b = await get(n); return b ? { modelAssetBuffer: b } : { modelAssetPath: at(n) }; };

  async function start(again = 0) {
    const my = ++run; back = false; btn.disabled = true; say("Asking for the camera");
    let cam;
    try { cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); }
    catch (e) {
      if (my !== run) return settle(); if (!again && e && /^(NotReadable|Abort)Error$/.test(e.name)) { await new Promise((r) => setTimeout(r, 1200)); return my === run ? start(1) : settle(); }      // something else still holds it: once more
      settle(); return stop(e && e.name === "NotFoundError" ? "No camera found" : e && e.name === "NotReadableError" ? "Another app is using the camera" : "The camera is not available here. Open this page in Chrome and allow the camera"); }
    settle(); if (my !== run) { for (const t of cam.getTracks()) t.stop(); return; }
    stream = cam; video.srcObject = cam; box.classList.add("on"); btn.textContent = "Stop camera"; btn.setAttribute("aria-pressed", "true"); btn.disabled = false; on = true; say("Getting ready");
    for (const t of cam.getTracks()) t.addEventListener("ended", () => { if (stream === cam) stop("The camera stopped"); });
    try {
      await video.play();
      if (!reader) {
        const V = await import(at("vision.js"));
        const files = { wasmLoaderPath: at("vision_wasm_internal.js"), wasmBinaryPath: at("vision_wasm_internal.wasm") };
        const hand = await model("model.bin"), figure = await model("pose.bin");
        const open = (delegate) => V.GestureRecognizer.createFromOptions(files, { baseOptions: { ...hand, delegate }, runningMode: "VIDEO", numHands: 2, minHandDetectionConfidence: 0.4, minHandPresenceConfidence: 0.4, minTrackingConfidence: 0.4 });
        const body = (many) => (delegate) => V.PoseLandmarker.createFromOptions(files, { baseOptions: { ...figure, delegate }, runningMode: "VIDEO", numPoses: many, minPoseDetectionConfidence: 0.4, minPosePresenceConfidence: 0.4, minTrackingConfidence: 0.4 });
        const hands = await open("GPU").catch(() => open("CPU")); const made = (many) => body(many)("GPU").catch(() => body(many)("CPU")).catch((e) => { console.warn(e); return null; }); poser = await made(1); crowd = poser && await made(3); for (const r of [crowd, poser]) try { if (r && video.videoWidth) r.detectForVideo(video, performance.now()).close?.(); } catch (_) { /* the first look is only to warm it up */ } looked = performance.now(); reader = hands; delete stock["model.bin"]; delete stock["pose.bin"];      // without the body reader the hands still work
      }
    } catch (e) { console.warn(e); return my === run && stop("Gesture control could not load. Try again"); }
    if (my === run) { say("Show me your hand"); lookedAt = 0; look(my); }
  }
  const over = () => { if (window.ROBOT_TALK && window.ROBOT_TALK.end) window.ROBOT_TALK.end(); };      // he says that it is off (robot-voice.js)
  // he has said "Open gesture control", or you did: the camera opens. asked: settled when the question about the camera is answered
  const LASTS = 40; let used = 0;                                    // seconds with the camera really at work
  let opened = false, settle; let answered = Promise.resolve(); settle = () => {};
  window.ROBOT_CAMERA = { asked: () => answered, get on() { return on || btn.disabled || !!back; }, off() { opened = true; back = false; settle(); if (on || btn.disabled) stop(); }, again() { opened = false; back = false; used = 0; if (on || btn.disabled) stop(); }, open() { if (opened) return; opened = true; answered = new Promise((r) => { settle = r; }); if (on) settle(); else if (!btn.disabled) start(); else settle(); } };
  btn.addEventListener("click", () => { back = false; if (on) { stop(); over(); } else { used = 0; start(); } });
  // out of sight the camera is off; when you come back it goes on
  document.addEventListener("visibilitychange", () => { if (document.hidden) { if (on) { stop("The camera is off"); back = true; } } else if (back && !on && !btn.disabled) start(); });

  let lastTime = -1, turn = 0, body = null, bodyAt = 0, seenHands = [], lookedAt = 0;
  // several people: he follows one of them, until that one goes or another stands clearly nearer for a moment
  let people = [], him = null, rival = 0, many = -9e9, looked = 0;
  // one person is read the quick way; every two seconds a look round for others, and while there are others they are all read
  function bodies(t) { if (!crowd || (t - many > 2500 && t - looked < 2000)) return poser.detectForVideo(video, t); looked = t; const r = crowd.detectForVideo(video, t); if (r.landmarks.length > 1) many = t; return r; }
  function choose(r, now) {
    people = r.landmarks.map((at, i) => ({ at, room: r.worldLandmarks[i], x: (at[11].x + at[12].x) / 2, y: (at[11].y + at[12].y) / 2, big: Math.max(Math.hypot(at[11].x - at[12].x, at[11].y - at[12].y), Math.hypot((at[11].x + at[12].x - at[23].x - at[24].x) / 2, (at[11].y + at[12].y - at[23].y - at[24].y) / 2) * 0.7) })); if (!people.length) return null;
    const far = (p) => Math.hypot(p.x - him.x, p.y - him.y), near = people.reduce((a, b) => (b.big > a.big ? b : a)); let one = him && now - him.now < 1 ? people.reduce((a, b) => (far(b) < far(a) ? b : a)) : null; if (one && far(one) > 0.12 + him.big) one = null;
    if (one && near !== one && near.big > one.big * 1.35) { rival = rival || now; if (now - rival > 0.7) one = null; } else rival = 0;
    if (!one) { one = near; rival = 0; if (him) anew(); } him = { x: one.x, y: one.y, big: one.big, now }; return one;
  }
  // somebody else: nothing of the one before is kept
  function anew() { facing.at = null; bodyOf.out = null; past.length = 0; hop = null; for (const n in held) delete held[n]; kept = {}; for (const n in firm) delete firm[n]; touched = 0; toggled = false; side = {}; vSince = 0; flyFrom = 0; }
  // with several people the hand reader gets the picture with only the one he follows in it
  const only = document.createElement("canvas"), pen = only.getContext("2d");
  function picture() {
    if (people.length < 2 || !him || !video.videoWidth) return video; const w = video.videoWidth, h = video.videoHeight; if (only.width !== w) { only.width = w; only.height = h; } pen.fillStyle = "#777"; pen.fillRect(0, 0, w, h);
    const wide = Math.max(0.06, him.big) * 2.3 * w, x = Math.max(0, him.x * w - wide), r = Math.min(w, him.x * w + wide); if (r - x < 2) return video; pen.drawImage(video, x, 0, r - x, h, x, 0, r - x, h); return only;
  }
  // of several people's hands only those of the one he follows
  function theirs(hands) {
    if (people.length < 2 || !body) return hands; const off = (p, h) => Math.min(...[15, 16].map((i) => Math.hypot(p.at[i].x - h.wrist.x, p.at[i].y - h.wrist.y)));
    return hands.filter((h) => { const d = off(body, h); return people.every((p) => p === body || off(p, h) >= d); });
  }
  function look(my) {
    if (my !== run) return; const t = performance.now(); if (lookedAt && DO.standing()) used += (t - lookedAt) / 1000; lookedAt = t;
    if (used >= LASTS) { used = 0; stop(); return over(); }
    if (video.readyState > 1 && video.currentTime !== lastTime) {
      lastTime = video.currentTime; turn ^= 1;
      try {
        if (turn && poser && DO.standing()) { const r = bodies(t); body = choose(r, t / 1000); if (r.close) r.close(); }      // one look for the body, the next for the hands
        else { const r = reader.recognizeForVideo(picture(), t);
          seenHands = r.landmarks.map((p, i) => ({ x: 1 - (p[0].x + p[5].x + p[17].x) / 3, y: (p[0].y + p[5].y + p[17].y) / 3, wrist: p[0], room: r.worldLandmarks[i], form: formOf(p), hand: ((r.handednesses || r.handedness || [])[i] || [{}])[0].categoryName, sign: r.gestures[i][0] && r.gestures[i][0].score > 0.45 ? r.gestures[i][0].categoryName : "None" })); }      // x as in a mirror
        read(theirs(seenHands).slice(0, 2), t / 1000, body);
      } catch (e) { console.warn(e); return stop("Gesture control stopped. Try again"); }
    }
    setTimeout(() => requestAnimationFrame(() => look(my)), Math.max(12, (poser ? 45 : 70) - (performance.now() - t)));      // a short rest between looks, so the robot stays smooth
  }

  /* ---------- your body, as directions for his: x to the right of the screen, y up, z toward you, as in a mirror ---------- */
  const RADS = Math.PI / 180, limit = (v, a, b) => Math.max(a, Math.min(b, v));
  const minus = (a, b) => [-(a.x - b.x), -(a.y - b.y), -(a.z - b.z)], size = (v) => Math.hypot(...v) || 1e-6, unit = (v) => { const l = size(v); return v.map((c) => c / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
  const bend = (a, b) => Math.acos(limit(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)) / RADS;
  // what the camera reads trembles a little each time: a point that rests is held still, one that moves fast is let through at once
  let kept = {};
  function steady(name, pts, now, slowest, quick) {
    const part = (hz, dt) => 1 / (1 + 1 / (6.283 * hz * dt)); let k = kept[name]; if (!k || now - k.t > 0.6 || now < k.t) { kept[name] = { t: now, p: pts.map((q) => ({ ...q })), v: pts.map(() => [0, 0, 0]) }; return kept[name].p; }
    const dt = Math.max(0.01, now - k.t), a = part(1, dt); k.t = now;
    k.p = pts.map((q, i) => { const o = { ...q }, was = k.p[i], v = k.v[i]; ["x", "y", "z"].forEach((c, j) => { v[j] += ((q[c] - was[c]) / dt - v[j]) * a; }); const go = part(slowest + quick * Math.hypot(v[0], v[1], v[2] * 0.5), dt); for (const c of ["x", "y"]) o[c] = was[c] + (q[c] - was[c]) * go; o.z = was.z + (q.z - was.z) * go * 0.7; return o; });      // how near you are is read less surely than the rest
    return k.p;
  }
  const firm = {}, sure = (name, low) => (firm[name] = low > (firm[name] ? 0.4 : 0.75));      // seen or not: it takes more to change its mind than to keep it
  /* ---------- a pinch and a finger heart, from the shape of the hand alone, measured in lengths of its palm ---------- */
  function shapeOf(h) {
    const p = h.room; if (!p || h.shape) return h.shape; const d = (a, b) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y, (p[a].z - p[b].z) * 0.6), palm = d(9, 0) || 1e-6;
    const q = { first: d(4, 8) / palm, middle: d(4, 12) / palm, far: d(8, 0) / palm, long: d(12, 0) / palm }; q.pinch = q.first < 0.3 && q.far > 1.15; q.heart = Math.min(q.first, d(4, 7) / palm) < 0.36 && q.far > 1.08 && [12, 16, 20].every((n) => d(n, 0) / palm < 1.12); return (h.shape = q);      // far: in a fist the first finger is rolled in
  }
  // the finger heart: thumb and first finger crossed at their tips, the other three closed; held for a moment
  let heartFrom = 0, heartLast = 0;
  function hearted(hands, now) {
    let seen = false; for (const h of hands) { const q = shapeOf(h); if (q && q.heart) { seen = true; h.sign = "Heart"; } }
    if (seen) { heartFrom = heartFrom || now; heartLast = now; } else if (now - heartLast > 0.25) heartFrom = 0;
    return seen && now - heartFrom > 0.3;
  }
  let grip = null, gripFrom = 0, gripLost = 0, gripped = false;      // what the pinch does now: "move" or "size", and where it began
  function pinching(hands, now, free) {
    const loose = grip ? 0.5 : 0.3, held = hands.filter((h) => { const q = shapeOf(h); return q && ((q.pinch && h.sign !== "Heart") || (grip && q.first < loose && q.far > 1)); }), mode = held.length > 1 ? "size" : held.length ? "move" : null;
    if (!grip) {
      if (!mode || !free) { gripFrom = 0; if (!mode) gripped = false; return false; }
      gripFrom = gripFrom || now; for (const h of held) h.sign = "Pinch"; if (gripped || now - gripFrom < (mode === "size" ? 0.12 : 0.24)) return true;      // one hand alone waits a moment for the other
    } else if (!mode || (grip.mode === "size" && mode === "move")) {      // a look or two without it is no letting go
      gripLost = gripLost || now; if (now - gripLost < 0.22) return true; const was = grip.mode; grip = null; gripFrom = gripLost = 0; gripped = !!mode; DO.grab(false); say(was === "size" ? "Size set" : "Put down"); return true;
    }
    gripLost = 0; for (const h of held) h.sign = "Pinch"; const [a, b] = held, x = b ? (a.x + b.x) / 2 : a.x, y = b ? (a.y + b.y) / 2 : a.y, apart = b ? Math.max(0.05, Math.hypot(a.x - b.x, (a.y - b.y) * 0.75)) : 1;
    if (!grip || grip.mode !== mode) { if (!DO.grab(true, mode === "move")) { gripFrom = now; return true; } const o = DO.placed(); grip = { mode, x, y, apart, o }; say(mode === "size" ? "Size · Hands apart: larger" : "Holding him · Move your hand"); }
    const { o } = grip, gain = mode === "move" ? 1.6 : 0; DO.carry(o.x + (x - grip.x) * gain, o.y + (y - grip.y) * gain, mode === "size" ? o.k * Math.pow(apart / grip.apart, 1.15) : o.k); return true;
  }
  // the hand as it stands in the picture, in metres from its wrist: truer to the fingers than the reader's own 3D hand, which can come out bent
  function formOf(p) { const h = video.videoWidth ? video.videoHeight / video.videoWidth : 0.75, o = p.map((q) => ({ x: q.x - p[0].x, y: (q.y - p[0].y) * h, z: q.z - p[0].z })), k = 0.09 / (Math.hypot(o[9].x, o[9].y, o[9].z) || 1e-6); for (const q of o) { q.x *= k; q.y *= k; q.z *= k; } return o; }
  const calm = (v, d) => Math.sign(v) * Math.max(0, Math.abs(v) - d);      // very small leanings do not count
  // how far his wrist can turn from the forearm: as far as yours
  function wristed(dir, fore) { const a = bend(dir, fore), most = 70; if (a <= most) return dir; const side = unit(dir.map((v, i) => v - fore[i] * Math.cos(a * RADS))); return fore.map((v, i) => v * Math.cos(most * RADS) + side[i] * Math.sin(most * RADS)); }
  // the hand in its own frame: x to the thumb's side, y along the palm, z out of the palm. Each finger: how far its three joints are bent and how far it leans aside; the thumb: which way its three bones point
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function handOf(p, s) {
    const a = minus(p[5], p[0]), b = minus(p[17], p[0]), y = unit(minus(p[9], p[0])), n = cross(b, a).map((v) => v * s), z = unit(n.map((v, i) => v - y[i] * dot(n, y))), w = minus(p[5], p[17]), x = unit(w.map((v, i) => v - y[i] * dot(w, y) - z[i] * dot(w, z))), curl = [[4, 10, 12]], splay = [0], bone = (j) => unit(minus(p[j + 1], p[j]));
    for (let f = 1; f < 5; f++) {
      const j = f * 4 + 1, seg = [bone(j), bone(j + 1), bone(j + 2)], first = Math.atan2(dot(seg[0], z), dot(seg[0], y)) / RADS, mid = Math.max(0, bend(seg[0], seg[1]) - 4), tip = Math.max(0, bend(seg[1], seg[2]) - 3), lost = Math.max(0, mid - 70);
      curl.push([limit(limit(first, -20, 90) + lost * 0.7, -20, 88), limit(mid, 0, 100), limit(tip + Math.max(0, mid - 100) * 0.8, 0, 70)]);      // of a folded finger the camera sees too little bend at the knuckle and too much in the middle
      splay.push(limit(Math.atan2(dot(seg[0], x), Math.hypot(dot(seg[0], y), dot(seg[0], z))) / RADS, -32, 22));
    }
    const thumb = [1, 2, 3].map((j) => { const v = bone(j); return [dot(v, x), dot(v, y), dot(v, z)]; }), over = limit(-thumb[2][0], 0, 1); thumb[0][2] += 0.75 * over; thumb[1][2] += 0.6 * over;      // a thumb laid across goes over the fingers, not through the palm
    return { dir: y, face: z, curl, splay, thumb };
  }
  const facing = { at: null, seen: -9, odd: 0, busy: -9, was: 0 }, held = {}, around = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  /* ---------- a jump: all of you goes up at once and comes down, measured in lengths of your trunk against where you stood ---------- */
  const past = []; let hop = null, hopped = -9, leap = 0;
  function jumped(b, now) {
    const p = b.at, there = (...n) => n.every((i) => (p[i].visibility ?? 1) > 0.5 && p[i].y > -0.05 && p[i].y < 1.05), shoulder = (p[11].y + p[12].y) / 2, hip = (p[23].y + p[24].y) / 2, trunk = hip - shoulder; if (!there(11, 12, 23, 24) || trunk < 0.06) { hop = null; past.length = 0; return false; }
    const feet = there(27, 28) ? Math.max(p[27].y, p[28].y) : null; past.push({ now, shoulder, hip, feet, trunk }); while (past.length && now - past[0].now > 2) past.shift();
    const was = past.filter((q) => now - q.now > 0.3 && now - q.now < 1.8); if (was.length < 5 || now - hopped < 1.5) return false;
    const mid = (k) => { const v = was.map((q) => q[k]).filter((x) => x !== null).sort((a, b) => a - b); return v.length > was.length / 2 ? v[v.length >> 1] : null; }, T = mid("trunk"), stood = mid("feet"), up = Math.min(mid("shoulder") - shoulder, mid("hip") - hip) / T, whole = Math.abs(trunk / T - 1) < 0.2;      // whole: you have come no nearer
    const still = Math.max(...was.map((q) => q.hip)) - Math.min(...was.map((q) => q.hip)) < T * 0.9;
    if (stood !== null && feet !== null) { if (whole && still && up > 0.16 && (stood - feet) / T > 0.12) { hopped = now; return true; } return false; }      // both feet are off the floor
    if (!hop) { if (whole && still && up > 0.2) hop = { now, top: up }; return false; }      // the feet are not seen: it is a jump when you come down again at once
    hop.top = Math.max(hop.top, up); if (now - hop.now > 0.75) { hop = null; past.length = 0; return false; } if (up < hop.top * 0.4) { hop = null; hopped = now; return true; } return false;
  }
  function bodyOf(b, hands, now) {
    if (b !== bodyOf.last) { bodyOf.last = b; bodyOf.room = steady("room", b.room, now, 0.8, 3.2); bodyOf.at = steady("at", b.at, now, 0.8, 7); }
    const p = bodyOf.room, q = bodyOf.at, low = (...n) => Math.min(...n.map((i) => (b.at[i].y > -0.12 && b.at[i].y < 1.06 && b.at[i].x > -0.12 && b.at[i].x < 1.12 ? b.at[i].visibility ?? 1 : 0))), out = {};
    const hips = sure("hips", Math.max(low(23), low(24))), high = video.videoWidth ? video.videoHeight / video.videoWidth : 0.75, tall = hips ? Math.abs(middle(q[11], q[12]).y - middle(q[23], q[24]).y) * high : 0;
    if (!sure("body", firm.body ? Math.max(low(11), low(12)) : low(11, 12)) || Math.hypot(q[11].x - q[12].x, q[11].y - q[12].y) + tall < 0.05) return null;      // seen from the side one shoulder hides the other
    const across = minus(p[12], p[11]), up = minus(middle(p[11], p[12]), middle(p[23], p[24]));      // across: from the left of the screen to the right
    // which way you face, all the way round. The reader now and then takes your back for your front: such a jump counts only when it lasts
    const round = Math.atan2(-across[2], across[0]); if (facing.at === null || now - facing.seen > 1) facing.at = facing.was = round; facing.seen = now;
    if (Math.abs(around(round - facing.at)) > 1.9) { facing.odd = facing.odd || now; if (now - facing.odd < 0.4 && bodyOf.out) return bodyOf.out; } facing.odd = 0; facing.at = round; if (now - (facing.since || 0) > 0.25) { if (Math.abs(around(round - facing.was)) > 0.22) facing.busy = now; facing.was = round; facing.since = now; }
    out.turn = calm(round, 0.07); { const c = Math.cos(round), i = Math.sin(round); [up[0], up[2]] = [up[0] * c - up[2] * i, up[0] * i + up[2] * c]; }      // up: how he leans, seen from his own front
    out.lean = hips ? limit(calm(-Math.atan2(up[0], up[1]), 0.03), -0.6, 0.6) : limit(calm(Math.atan2(across[1], Math.abs(across[0]) + 0.02), 0.03), -0.5, 0.5) * 0.7; out.bow = hips ? limit(calm(Math.atan2(up[2], up[1]) - 0.08, 0.07), -0.3, 0.9) * 0.8 : 0;
    const ears = minus(p[8], p[7]), nose = minus(p[0], middle(p[7], p[8])); out.yaw = round + limit(around(Math.atan2(nose[0], nose[2]) - round), -1.1, 1.1) * (Math.cos(round) < -0.2 ? 0.5 : 1); out.nod = limit(-Math.atan2(nose[1], Math.hypot(nose[0], nose[2])) - 0.12, -0.6, 0.7); out.tilt = limit(Math.atan2(ears[1], Math.hypot(ears[0], ears[2])), -0.6, 0.6);
    const mid = 1 - (q[11].x + q[12].x) / 2; out.legs = sure("legs", low(23, 24, 25, 26, 27, 28)); out.x = out.legs ? limit(calm(mid - 0.5, 0.02) * 10, -4.5, 4.5) : limit(calm(mid - 0.5, 0.04) * 2, -0.6, 0.6);
    // your hand resting on your chest
    const wide = Math.max(Math.hypot(q[11].x - q[12].x, (q[11].y - q[12].y) * high), tall * 0.55), chest = middle(q[11], q[12]); chest.y += wide * 0.42 / high; out.touch = 9;      // touch: how far your hand is from there, in widths of your shoulders
    for (const [name, s, sh, el, wr, hip, knee, foot, little, first] of [["L", 1, 12, 14, 16, 24, 26, 28, 18, 20], ["R", -1, 11, 13, 15, 23, 25, 27, 17, 19]]) {
      const g = out[name] = {}, arm = sure("arm" + name, low(el)), fore = sure("fore" + name, low(wr)); if (arm) { g.up = unit(minus(p[el], p[sh])); g.fore = fore ? unit(minus(p[wr], p[el])) : g.up; }
      if (out.legs) { g.thigh = unit(minus(p[knee], p[hip])); const shin = minus(p[foot], p[knee]); shin[2] *= 0.6; g.shin = unit(shin); }
      let best = null, near = 0.16; if (fore) for (const h of hands) { if (!h.wrist || !h.room) continue; const off = (i) => Math.hypot(h.wrist.x - q[i].x, h.wrist.y - q[i].y), d = off(wr), e = low(31 - wr) > 0.4 ? off(31 - wr) : 9, mine = h.hand ? h.hand === (s > 0 ? "Right" : "Left") : d < e; if (d < near && (d < e - 0.05 || (d < e + 0.05 && mine))) { near = d; best = h; } }      // the hand at the end of this arm; where both wrists are close together, left or right decides
      if (best && arm) { best.side = s > 0 ? "right" : "left"; if (best !== bodyOf[name]) { bodyOf[name] = best; bodyOf["points" + name] = steady("hand" + name, best.form || best.room, now, 1, 9); } Object.assign(g, handOf(bodyOf["points" + name], s)); }
      else if (arm && fore) {                                      // its fingers are not seen clearly: which way it points and turns is still known from the body
        const a = minus(p[first], p[wr]), c = minus(p[little], p[wr]), face = cross(c, a).map((v) => v * s); if (size(face) > 2e-4) { g.dir = unit(a.map((v, i) => v + c[i])); g.face = unit(face); g.rough = true; }
      }
      if (g.dir) g.dir = wristed(g.dir, g.fore);
      if (g.curl) held[name] = { at: now, dir: g.dir, face: g.face, curl: g.curl, splay: g.splay, thumb: g.thumb }; else if (g.fore && held[name] && now - held[name].at < 0.7) { const { dir, face, curl, splay, thumb } = held[name]; g.show = { dir, face, curl, splay, thumb }; }      // the fingers out of sight for a moment: his hand stays as it was
      const tip = middle(middle(q[first], q[little]), q[wr]); if (fore) out.touch = Math.min(out.touch, Math.hypot(tip.x - chest.x, (tip.y - chest.y) * high) / wide);
    }
    if (Math.cos(round) < 0.92 || now - facing.busy < 0.6) out.touch = 9;      // only from the front, and not while you turn
    // both arms down, both palms to the floor
    const press = (g) => g.up && g.up[1] < -0.5 && g.fore[1] < -0.25 && (g.dir ? (g.face[1] < -0.35 && g.dir[1] > -0.85 ? 1 : 0) : 0.5); out.stay = press(out.L) + press(out.R) >= 1.5;      // enough to keep him up once he flies
    // to take off, nothing by chance: both arms hang straight down, and both hands are shown flat, palms to the floor (or, when the fingers are seen, to the camera)
    const shown = (g) => g.up && g.dir && g.up[1] < -0.72 && g.fore[1] < -0.72 && g.up[0] * g.fore[0] + g.up[1] * g.fore[1] + g.up[2] * g.fore[2] > 0.8 && (!g.curl || g.curl.slice(1).every((c) => c[0] + c[1] < 95)) && ((g.face[1] < -0.5 && g.dir[1] > -0.8) || (g.curl && g.face[2] > 0.6 && g.dir[1] < -0.6)); out.fly = !!(shown(out.L) && shown(out.R));
    return (bodyOf.out = out);
  }

  /* ---------- what the hands mean ---------- */
  let side = {}, wide = 0, quietMask = 0, seen = null, vSince = 0, vLast = 0, vDone = false, fistBefore = false, swiped = 0;
  let flyFrom = 0, flyLast = 0, flying = false, flown = false;
  let touched = 0, toggled = false;                                // since when your hand is on your chest
  let copied = 0;                                                  // when your body was last seen
  let streams = false, lost = 0, aim = null, from = null;                                 // the light from both hands; since when one of yours is missing
  function forget() { DO.copy(null); if (grip) DO.grab(false); facing.at = null; bodyOf.out = null; past.length = 0; hop = null; for (const n in held) delete held[n]; grip = null; gripFrom = gripLost = 0; gripped = false; heartFrom = 0; if (streams) DO.stream(false); streams = false; lost = 0; body = him = null; people = []; many = -9e9; looked = 0; seenHands = []; copied = 0; kept = {}; for (const n in firm) delete firm[n]; touched = 0; toggled = false; side = {}; wide = 0; seen = null; vSince = 0; fistBefore = false; }
  // where the light goes: as far from the middle of the screen as your hands have moved since it began; a small movement of yours is a large one of his
  function aimed(got) {
    if (!from) { from = {}; aim = { left: [0, 0], right: [0, 0] }; }
    for (const s of ["left", "right"]) { const h = got[s]; if (!h || h.sign === "Closed_Fist") continue; const o = from[s] = from[s] || [h.x, h.y]; aim[s] = [calm(h.x - o[0], 0.012) * 2.6, calm(h.y - o[1], 0.012) * 2.4]; }
    return aim;
  }
  function read(hands, now, body) {
    const stands = DO.standing(), you = stands && body ? bodyOf(body, hands, now) : null; if (you) { if (!copied) say("He copies you · Touch your chest: colour · Two fingers: mask · Fist, then open: shoot · Both together: beam · Pinch: pick him up · Pinch with both: size"); copied = now; DO.copy(you); } else if (copied && (!stands || now - copied > 0.8)) { copied = 0; DO.copy(null); }
    if (stands && DO.burned() && !grip && !streams && hearted(hands, now) && DO.unburn()) say("Finger heart · The chat is back");
    const pinch = stands && !(you && you.fly && !grip) && pinching(hands, now, !streams), V = !pinch && hands.some((h) => h.sign === "Victory");
    const busy = streams || pinch || (side.left && side.left.fist) || (side.right && side.right.fist);      // hands that shoot can pass in front of your chest
    if (you && you.touch < 0.27 && !V && !busy) { touched = touched || now; if (!toggled && now - touched > 0.4 && now > quietMask) { toggled = true; quietMask = now + 2; if (DO.paint()) say("Colour"); } } else if (you) { touched = 0; if (you.touch > 0.36) toggled = false; }      // it counts once; take your hand away before the next time
    if (stands && body && body !== jumped.last) { jumped.last = body; if (jumped(body, now)) leap = now; }
    if (leap && now - leap < 1.2 && stands && !pinch && !flying) { if (streams) { streams = false; lost = 0; DO.stream(false); } if (DO.hover(4.5)) { leap = 0; say("Jump · Flying"); } } else leap = 0;      // he may still have to finish what he is doing
    if (you && !pinch && (flying ? you.stay : you.fly)) { flyFrom = flyFrom || now; flyLast = now; if (now - flyFrom > 0.9 && !flown) { if (flying) { if (!DO.hover(true)) flown = true; } else if (DO.hover()) { flying = true; say("Flying"); } } } else if (now - flyLast > (flying ? 0.5 : 0.2)) { flyFrom = 0; flown = flying = false; }      // held: he stays up a while; let go, and he comes down
    if (stands && DO.burned() && !streams && !pinch && !/heart/.test(note.textContent)) say("Finger heart: the chat comes back");
    else if (!hands.length && !copied && !(stands && DO.burned())) say("Show me your hand");
    if (!stands) {                                          // behind the glass
      side = {}; const h = hands.find((q) => q.sign !== "Closed_Fist") || hands[0]; if (!h) { seen = null; fistBefore = false; return; }
      DO.point(h.x, h.y);
      if (seen && now - seen.t < 0.4) { const dx = h.x - seen.x, v = Math.abs(dx) / (now - seen.t); if (v > 0.9 && Math.abs(dx) > Math.abs(h.y - seen.y) && now > swiped) { DO.swipe(seen.x, h.x, h.y); say("Swipe"); } }
      seen = { x: h.x, y: h.y, t: now };
      const fist = hands.some((q) => q.sign === "Closed_Fist"); if (fist && !fistBefore) { DO.punch(); say("Punch"); } else if (!fist && now - seen.t < 0.1 && !/Swipe/.test(note.textContent)) say("Swipe to cut the wires · Fist to punch"); fistBefore = fist; return;
    }
    seen = null; const two = hands.length === 2, got = { left: null, right: null };
    if (copied) { for (const h of hands) if (h.side) got[h.side] = h; }
    else if (two) { const [a, b] = hands[0].x < hands[1].x ? hands : [hands[1], hands[0]]; got.left = a; got.right = b; } else if (hands[0]) got[hands[0].x < 0.5 ? "left" : "right"] = hands[0];
    const pair = ["left", "right"];
    if (streams) {                                              // it lasts while both hands are there; a moment in which the camera loses one does not end it
      const shut = pair.some((s) => got[s] && got[s].sign === "Closed_Fist"), gone = pair.some((s) => !got[s]); lost = shut || gone ? lost || now : 0;
      if ((lost && now - lost > (shut ? 0.2 : 0.6)) || (you && you.fly) || !DO.stream(true, aimed(got))) { streams = false; lost = 0; DO.stream(false); say("Close both hands, then open: beam"); for (const s of pair) if (side[s]) side[s].ready = 0; }
    }
    for (const s of pair) {
      const h = got[s], k = side[s] = side[s] || { open: 0, gone: 0, fist: 0, up: false };
      if (h && h.sign === "Open_Palm") {
        k.open = k.open || now; k.gone = 0; if (!copied && !k.up && now - k.open > 0.15) { k.up = true; DO.lift(s, true); say("Hand up"); }
        if (k.fist && now - k.fist > 0.12 && now - k.last < 0.9) k.ready = now;
        k.fist = 0;
      } else k.open = 0;
      if (h && h.sign === "Closed_Fist") { k.fist = k.fist || now; k.last = now; k.gone = 0; } else if (k.fist && now - k.last > 0.9) k.fist = 0;
      if (h) k.gone = 0; else if (k.up) { k.gone = k.gone || now; if (now - k.gone > 1) { k.up = false; DO.lift(s, false); } }
    }
    if (!streams) {                                             // a hand that has opened: with the other one it is the stream, alone it is one shot
      const [a, b] = pair.map((s) => side[s]); if (a.ready && b.ready) { a.ready = b.ready = 0; from = aim = null; if (DO.stream(true, aimed(got))) { streams = true; lost = 0; say("Beam · Move to aim"); } }
      else for (const [k, o, s] of [[a, b, "left"], [b, a, "right"]]) if (k.ready && (!o.fist || now - k.ready > 0.4)) { k.ready = 0; if (DO.shoot(s, !!copied)) say("Shoot"); }      // while the other is still closed he waits a moment for it
    }
    if (V) { vSince = vSince || now; vLast = now; if (!vDone && now - vSince > 0.35 && now > quietMask) { vDone = true; quietMask = now + 1.5; DO.mask(); say("Mask"); } } else if (now - vLast > 0.4) { vSince = 0; vDone = false; }      // one sign, one change: lower the fingers before the next
    if (!copied && !streams && two && hands.every((h) => h.sign === "Open_Palm")) { const w = Math.abs(hands[0].x - hands[1].x); if (wide && Math.abs(w - wide) > 0.004) DO.zoom(Math.max(-0.25, Math.min(0.25, (wide - w) * 2.4))); wide = w; } else wide = 0;
  }
  window.ROBOT_SEES = read;                                        // (for the tests)
})();
