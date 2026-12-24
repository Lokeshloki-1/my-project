/* Gesture control: the camera sees your hands, and he follows them. It runs on this device: no picture is kept or sent.
   The hand reader in hands/ is MediaPipe Tasks Vision 0.10.21 with its gesture model, by Google (Apache License 2.0, see hands/LICENSE).

   While he hangs behind the glass:  your hand moves his; a fast sideways swipe cuts the wires; a fist is a punch
   Once he stands:                   an open palm lifts his hand on the same side, and he lowers it when yours goes away;
                                     close the hand on the right and open it: he shoots; two fingers (V): the mask;
                                     both palms: move them apart or together to zoom */
(() => {
  const boot = document.getElementById("boot"), DO = window.ROBOT_HANDS; if (!boot || !DO) return;      // DO: what the hands can do, from preloader.js
  const make = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };
  const box = make("div", "hands"), video = make("video", "hands__v"), note = make("p", "hands__s"), btn = make("button", "hands__b", "Gesture control");
  btn.type = "button"; btn.setAttribute("aria-pressed", "false"); note.setAttribute("role", "status"); video.muted = video.playsInline = true; box.append(video, note, btn); boot.append(box);
  let reader = null, stream = null, on = false, run = 0;
  const say = (s) => { if (note.textContent !== s) note.textContent = s; };

  function stop(why = "") {
    on = false; run++; if (stream) for (const t of stream.getTracks()) t.stop(); stream = null; video.srcObject = null;
    box.classList.remove("on"); btn.textContent = "Gesture control"; btn.setAttribute("aria-pressed", "false"); btn.disabled = false; say(why); forget();
  }
  async function start() {
    const my = ++run; btn.disabled = true; say("Asking for the camera");
    let cam;
    try { cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); }
    catch (e) { return stop(e && e.name === "NotFoundError" ? "No camera found" : e && e.name === "NotReadableError" ? "Another app is using the camera" : "The camera is not available here. Open this page in Chrome and allow the camera"); }
    if (my !== run) { for (const t of cam.getTracks()) t.stop(); return; }
    stream = cam; video.srcObject = cam; box.classList.add("on"); btn.textContent = "Stop camera"; btn.setAttribute("aria-pressed", "true"); btn.disabled = false; on = true; say("Getting ready");
    for (const t of cam.getTracks()) t.addEventListener("ended", () => { if (stream === cam) stop("The camera stopped"); });
    try {
      await video.play();
      if (!reader) {
        const V = await import(new URL("hands/vision.js", document.baseURI)), at = (n) => new URL("hands/" + n, document.baseURI).href;
        const open = (delegate) => V.GestureRecognizer.createFromOptions({ wasmLoaderPath: at("vision_wasm_internal.js"), wasmBinaryPath: at("vision_wasm_internal.wasm") }, { baseOptions: { modelAssetPath: at("model.bin"), delegate }, runningMode: "VIDEO", numHands: 2 });
        reader = await open("GPU").catch(() => open("CPU"));
      }
    } catch (e) { console.warn(e); return my === run && stop("Gesture control could not load. Try again"); }
    if (my === run) { say("Show me your hand"); look(my); }
  }
  btn.addEventListener("click", () => (on ? stop() : start()));
  document.addEventListener("visibilitychange", () => { if (document.hidden && on) stop("The camera is off"); });

  let lastTime = -1;
  function look(my) {
    if (my !== run) return; const t = performance.now();
    if (video.readyState > 1 && video.currentTime !== lastTime) {
      lastTime = video.currentTime;
      try {
        const r = reader.recognizeForVideo(video, t);
        read(r.landmarks.map((p, i) => ({ x: 1 - (p[0].x + p[5].x + p[17].x) / 3, y: (p[0].y + p[5].y + p[17].y) / 3, sign: r.gestures[i][0] && r.gestures[i][0].score > 0.45 ? r.gestures[i][0].categoryName : "None" })), t / 1000);      // x as in a mirror
      } catch (e) { console.warn(e); return stop("Gesture control stopped. Try again"); }
    }
    setTimeout(() => requestAnimationFrame(() => look(my)), Math.max(15, 70 - (performance.now() - t)));      // about twelve looks a second, so the robot stays smooth
  }

  /* ---------- what the hands mean ---------- */
  let side = {}, wide = 0, quietMask = 0, seen = null, vSince = 0, fistBefore = false, swiped = 0;
  function forget() { side = {}; wide = 0; seen = null; vSince = 0; fistBefore = false; }
  function read(hands, now) {
    if (!hands.length) say("Show me your hand");
    if (!DO.standing()) {                                          // behind the glass
      side = {}; const h = hands.find((q) => q.sign !== "Closed_Fist") || hands[0]; if (!h) { seen = null; fistBefore = false; return; }
      DO.point(h.x, h.y);
      if (seen && now - seen.t < 0.4) { const dx = h.x - seen.x, v = Math.abs(dx) / (now - seen.t); if (v > 0.9 && Math.abs(dx) > Math.abs(h.y - seen.y) && now > swiped) { DO.swipe(seen.x, h.x, h.y); say("Swipe"); } }
      seen = { x: h.x, y: h.y, t: now };
      const fist = hands.some((q) => q.sign === "Closed_Fist"); if (fist && !fistBefore) { DO.punch(); say("Punch"); } else if (!fist && now - seen.t < 0.1 && !/Swipe/.test(note.textContent)) say("Swipe to cut the wires · Fist to punch"); fistBefore = fist; return;
    }
    seen = null; const two = hands.length === 2, got = { left: null, right: null };
    if (two) { const [a, b] = hands[0].x < hands[1].x ? hands : [hands[1], hands[0]]; got.left = a; got.right = b; } else if (hands[0]) got[hands[0].x < 0.5 ? "left" : "right"] = hands[0];
    for (const s of ["left", "right"]) {
      const h = got[s], k = side[s] = side[s] || { open: 0, gone: 0, fist: 0, up: false };
      if (h && h.sign === "Open_Palm") {
        k.open = k.open || now; k.gone = 0; if (!k.up && now - k.open > 0.15) { k.up = true; DO.lift(s, true); say("Hand up"); }
        if (s === "right" && k.fist && now - k.fist > 0.12 && now - k.last < 0.9) { if (DO.shoot()) say("Shoot"); }
        k.fist = 0;
      } else k.open = 0;
      if (h && h.sign === "Closed_Fist") { k.fist = k.fist || now; k.last = now; k.gone = 0; } else if (k.fist && now - k.last > 0.9) k.fist = 0;
      if (h) k.gone = 0; else if (k.up) { k.gone = k.gone || now; if (now - k.gone > 1) { k.up = false; DO.lift(s, false); } }
    }
    if (hands.some((h) => h.sign === "Victory")) { vSince = vSince || now; if (now - vSince > 0.35 && now > quietMask) { quietMask = now + 2.6; DO.mask(); say("Mask"); } } else vSince = 0;
    if (two && hands.every((h) => h.sign === "Open_Palm")) { const w = Math.abs(hands[0].x - hands[1].x); if (wide && Math.abs(w - wide) > 0.004) DO.zoom(Math.max(-0.25, Math.min(0.25, (wide - w) * 2.4))); wide = w; } else wide = 0;
  }
  window.ROBOT_SEES = read;                                        // (for the tests)
})();
