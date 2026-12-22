/* ------------------------------------------------------------------
   The scroll story: as the visitor scrolls, sparks gather, connect and
   settle into a constellation of topics around your name, with a blue
   star for the visitor. The camera zooms in and out with the scroll;
   at the end it can be zoomed by hand (+ / - buttons, pinch, ctrl+wheel).
   Story lines and topics come from data.js (STORY, NODES).
------------------------------------------------------------------- */
(() => {
  const P = window.PROFILE;
  const $ = (s) => document.querySelector(s);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const section = $("#story"), stage = $("#stage"), cv = $("#mindCv"), g = cv.getContext("2d");
  const capEl = $("#storyCap"), dotsEl = $("#storyDots"), hint = $("#storyHint");
  const STORY = window.STORY.map((s) => s.replace("{name}", P.name));
  const NODES = window.NODES;
  const END = STORY.length; // scene index of the final constellation


  // ---- world: your name in the middle, topics around it, the visitor bottom-left
  const ORIGIN = { x: 0, y: 0, z: 0 };
  const nodeWorld = NODES.map((n, i) => {
    const a = -Math.PI / 2 + (i / NODES.length) * Math.PI * 2 + 0.4;
    const r = i % 2 ? 0.62 : 0.84;
    return { x: Math.cos(a) * r * 1.3, y: Math.sin(a) * r * 0.74, z: ((i % 3) - 1) * 0.22, kind: i % 3 };
  });
  const YOU = { x: -1.2, y: 0.5, z: 0.1 };
  const nodeScreen = nodeWorld.map(() => ({ x: -999, y: -999 }));

  // what each scene looks like; zoom goes from deep inside the first spark out to the whole map
  const SCENES = [
    { zoom: 3.4, link: 0, wire: 0, label: 0, you: 0, youLine: 0, rays: 1 },
    { zoom: 2.2, link: 0, wire: 0, label: 0, you: 0, youLine: 0, rays: 0.85 },
    { zoom: 1.5, link: 1, wire: 0.5, label: 0, you: 0, youLine: 0, rays: 0.65 },
    { zoom: 1.12, link: 1, wire: 1, label: 0, you: 0, youLine: 0, rays: 0.5 },
    { zoom: 0.95, link: 1, wire: 1, label: 1, you: 0, youLine: 0, rays: 0.4 },
    { zoom: 0.88, link: 1, wire: 1, label: 1, you: 1, youLine: 1, rays: 0.35 },
    { zoom: 0.82, link: 1, wire: 1, label: 1, you: 1, youLine: 1, rays: 0.3 }, // the end
  ];
  const anim = { ...SCENES[0] }, goal = { ...SCENES[0] };
  let userZoom = 1, userZoomGoal = 1; // the visitor's own zoom at the end

  // ---- sparks
  const parts = Array.from({ length: 300 }, (_, i) => ({
    i, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0,
    s: Math.random() ** 3 * 1.8 + 0.45, b: 0.35 + Math.random() * 0.65,
    tint: Math.random() < 0.08 ? (Math.random() < 0.5 ? 1 : 2) : 0,
    ph: Math.random() * 6.28, u: Math.random(), v: Math.random(), w: Math.random(),
    far: { x: rnd(-3.6, 3.6), y: rnd(-2.3, 2.3), z: rnd(-1, 4) },
  }));
  parts.forEach((p) => { p.x = p.far.x; p.y = p.far.y; p.z = p.far.z; });

  // a gentle arc between two points (f = 0..1)
  function arc(a, b, f) {
    const mx = (a.x + b.x) / 2 - (b.y - a.y) * 0.2, my = (a.y + b.y) / 2 + (b.x - a.x) * 0.2, mz = (a.z + b.z) / 2;
    const h = 1 - f;
    return { x: h * h * a.x + 2 * h * f * mx + f * f * b.x, y: h * h * a.y + 2 * h * f * my + f * f * b.y, z: h * h * a.z + 2 * h * f * mz + f * f * b.z };
  }
  function layout(sc) {
    parts.forEach((p) => {
      let t = p.far;
      const i = p.i;
      if (sc === 0) {
        if (i < 36) t = { x: (p.u - 0.5) * 0.45, y: (p.v - 0.5) * 0.45, z: (p.w - 0.5) * 0.45 };
      } else if (sc === 1) {
        const a = p.u * Math.PI * 2, r = 0.44 + (p.v - 0.5) * 0.14;
        if (i < 210) t = { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.9, z: (p.w - 0.5) * 0.3 };
      } else if (sc === 2) {
        const c = arc(ORIGIN, nodeWorld[i % NODES.length], p.u);
        if (i < 240) t = { x: c.x + (p.v - 0.5) * 0.04, y: c.y + (p.w - 0.5) * 0.04, z: c.z };
      } else {
        const k = i % (NODES.length + 1), n = k === 0 ? ORIGIN : nodeWorld[k - 1];
        const rr = (k === 0 ? 0.17 : 0.11) * Math.cbrt(p.u), th = p.v * Math.PI * 2, ph = Math.acos(2 * p.w - 1);
        if (i < 265) t = { x: n.x + rr * Math.sin(ph) * Math.cos(th), y: n.y + rr * Math.sin(ph) * Math.sin(th), z: n.z + rr * Math.cos(ph) };
      }
      p.tx = t.x; p.ty = t.y; p.tz = t.z;
    });
  }

  // ---- glow sprites, soft rays, wireframes
  function sprite(r, gg, b) {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.12, `rgba(${r},${gg},${b},0.9)`);
    gr.addColorStop(0.38, `rgba(${r},${gg},${b},0.22)`);
    gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return c;
  }
  const SPR = [sprite(255, 255, 255), sprite(150, 185, 255), sprite(255, 195, 150)], BLUE = sprite(70, 110, 255);

  const RAYS = document.createElement("canvas");
  (() => {
    RAYS.width = RAYS.height = 512;
    const x = RAYS.getContext("2d"), c = 256;
    const gr = x.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, "rgba(255,255,255,0.11)"); gr.addColorStop(0.5, "rgba(255,255,255,0.03)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    x.filter = "blur(7px)";
    x.fillStyle = gr;
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.283 + Math.sin(i * 7.3) * 0.35, w = 0.035 + (i % 3) * 0.025;
      x.beginPath(); x.moveTo(c, c);
      x.lineTo(c + Math.cos(a - w) * c, c + Math.sin(a - w) * c);
      x.lineTo(c + Math.cos(a + w) * c, c + Math.sin(a + w) * c);
      x.closePath(); x.fill();
    }
  })();

  const PHI = (1 + Math.sqrt(5)) / 2;
  const SHAPES = [
    [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
    [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map((v) => v.map((c) => c * 0.62)),
    [[0, 1, PHI], [0, -1, PHI], [0, 1, -PHI], [0, -1, -PHI], [1, PHI, 0], [-1, PHI, 0], [1, -PHI, 0], [-1, -PHI, 0], [PHI, 0, 1], [-PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, -1]].map((v) => v.map((c) => c / 1.9)),
  ].map((v) => {
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    let min = Infinity;
    v.forEach((a, i) => v.forEach((b, j) => { if (i < j) min = Math.min(min, d(a, b)); }));
    const e = [];
    v.forEach((a, i) => v.forEach((b, j) => { if (i < j && d(a, b) < min * 1.05) e.push([i, j]); }));
    return { v, e };
  });

  // ---- size
  let W = 0, H = 0, DPR = 1, S = 1, CX = 0, CY = 0, bg = [];
  function resize() {
    DPR = Math.min(devicePixelRatio || 1, 2);
    W = stage.clientWidth; H = stage.clientHeight;
    cv.width = W * DPR; cv.height = H * DPR;
    S = Math.min(W * 0.36, H * 0.4);
    bg = Array.from({ length: Math.round((W * H) / 2800) }, () => ({
      x: Math.random(), y: Math.random(), r: Math.random() < 0.9 ? 1 : 1.8, a: 0.15 + Math.random() * 0.55,
      d: Math.random(), ts: 0.5 + Math.random() * 2, ph: Math.random() * 6.28,
    }));
  }
  resize();
  addEventListener("resize", resize);

  const cam = { rx: 0, ry: 0 }, mouse = { x: 0, y: 0 };
  function proj(x, y, z) {
    const cy = Math.cos(cam.ry), sy = Math.sin(cam.ry), cx = Math.cos(cam.rx), sx = Math.sin(cam.rx);
    const X = x * cy - z * sy; let Z = x * sy + z * cy;
    const Y = y * cx - Z * sx; Z = y * sx + Z * cx;
    const zoom = anim.zoom * userZoom;
    const d = 2.6 / Math.max(0.3, 2.6 + Z), sc = S * zoom * d;
    return { x: CX + X * sc, y: CY + Y * sc, s: d * zoom, z: Z };
  }
  function dotted(a, b, prog, color, n, size) {
    g.fillStyle = color;
    const upto = Math.floor(n * prog);
    for (let i = 0; i <= upto; i++) {
      const q = arc(a, b, i / n), p = proj(q.x, q.y, q.z);
      g.beginPath(); g.arc(p.x, p.y, size * Math.min(1.8, p.s), 0, 6.283); g.fill();
    }
  }

  // ---- scroll drives the story (and the zoom, continuously)
  let scene = -1, prog = 0;
  const FACE_STEPS = 1.2; // scroll after the constellation that brings the AI face up (scroll back up to shrink it)
  function onScroll() {
    const r = section.getBoundingClientRect(), vh = innerHeight;
    window.__storyCover = r.top <= 0 && r.bottom >= vh;
    const span = r.height - vh;
    // the story, one step at the constellation, then FACE_STEPS more where the AI face grows
    prog = clamp(-r.top / span) * (END + 1 + FACE_STEPS);
    const sc = Math.min(END, Math.floor(prog));
    const fp = clamp((prog - END - 1) / FACE_STEPS * 1.15);   // 0..1: how far the face has grown
    stage.style.setProperty("--fp", fp.toFixed(3));
    window.__storyFP = fp;
    // zoom slides smoothly between this scene's zoom and the next one's
    const f = prog - sc, next = SCENES[Math.min(sc + 1, SCENES.length - 1)];
    goal.zoom = SCENES[sc].zoom + (next.zoom - SCENES[sc].zoom) * Math.min(1, f);
    if (sc !== scene) setScene(sc);
  }
  function setScene(sc) {
    const back = sc < scene;
    scene = sc;
    layout(Math.min(sc, 3));
    const z = goal.zoom;
    Object.assign(goal, SCENES[sc]);
    goal.zoom = z;
    const wasEnd = stage.dataset.scene === "end";
    stage.dataset.scene = sc >= END ? "end" : String(sc);
    if ((sc >= END) !== wasEnd && window.__ai) window.__ai.storyEnd(sc >= END);
    if (sc < END) {
      userZoomGoal = 1;
      capEl.classList.add("fade");
      // (only if still on that scene: a quick scroll to the end must not bring an old line back)
      setTimeout(() => { if (scene !== sc) return; capEl.textContent = STORY[sc]; capEl.classList.remove("fade"); }, back ? 150 : 380);
    } else {
      capEl.classList.add("fade");
    }
    dotsEl.innerHTML = STORY.map((_, i) => `<i class="${i <= sc ? "on" : ""}"></i>`).join("");
  }
  addEventListener("scroll", onScroll, { passive: true });

  // ---- hand zoom at the end: buttons, pinch, ctrl+wheel
  const ZMIN = 0.55, ZMAX = 2.6;
  const zoomBy = (k) => { userZoomGoal = clamp(userZoomGoal * k, ZMIN, ZMAX); };
  $("#zoomIn").addEventListener("click", () => zoomBy(1.25));
  $("#zoomOut").addEventListener("click", () => zoomBy(0.8));
  stage.addEventListener("wheel", (e) => {
    if (scene < END || !(e.ctrlKey || e.metaKey)) return; // plain wheel keeps scrolling the page
    e.preventDefault();
    zoomBy(e.deltaY < 0 ? 1.1 : 0.9);
  }, { passive: false });
  let pinch = null;
  stage.addEventListener("touchstart", (e) => {
    if (e.touches.length === 2) pinch = { d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), z: userZoomGoal };
  }, { passive: true });
  stage.addEventListener("touchmove", (e) => {
    if (!pinch || e.touches.length !== 2 || scene < END) return;
    e.preventDefault();
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    userZoomGoal = clamp(pinch.z * (d / pinch.d), ZMIN, ZMAX);
  }, { passive: false });
  stage.addEventListener("touchend", () => { pinch = null; }, { passive: true });

  // ---- drag to turn the constellation round (mouse anywhere; touch at the end, where the page stops)
  const rot = { x: 0, y: 0, vx: 0, vy: 0 };
  let drag = null, dragged = false;
  cv.addEventListener("pointerdown", (e) => {
    if (pinch || (e.pointerType !== "mouse" && scene < END)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    dragged = false;
  });
  addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (pinch) { drag = null; return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!dragged && Math.hypot(dx, dy) < 6) return;
    if (!dragged) { dragged = true; try { cv.setPointerCapture(e.pointerId); } catch (_) {} stage.classList.add("dragging"); }
    drag.x = e.clientX; drag.y = e.clientY;
    rot.vy = dx * 0.006; rot.vx = dy * 0.004;
    rot.y += rot.vy; rot.x = clamp(rot.x + rot.vx, -1.1, 1.1);
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null; stage.classList.remove("dragging");
  };
  addEventListener("pointerup", endDrag);
  addEventListener("pointercancel", endDrag);

  // ---- pointer: parallax + tapping a topic star asks about it
  let hoverNode = -1, activeNode = -1, activeP = 0;
  stage.addEventListener("pointermove", (e) => {
    const b = stage.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    if (drag && dragged) return;
    mouse.x = (x / W - 0.5) * 2; mouse.y = (y / H - 0.5) * 2;
    hoverNode = -1;
    if (anim.wire > 0.5) nodeScreen.forEach((n, k) => { if (Math.hypot(x - n.x, y - n.y) < 30) hoverNode = k; });
    stage.classList.toggle("hover-node", hoverNode >= 0);
  });
  cv.addEventListener("click", (e) => {
    if (dragged) { dragged = false; return; } // that was a turn, not a tap
    if (e.pointerType && e.pointerType !== "mouse") {
      // touch has no hover: find the star under the finger
      const b = stage.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
      hoverNode = -1;
      if (anim.wire > 0.5) nodeScreen.forEach((n, k) => { if (Math.hypot(x - n.x, y - n.y) < 34) hoverNode = k; });
    }
    if (hoverNode < 0) return;
    activeNode = hoverNode; activeP = 0;
    window.__ai && window.__ai.ask(NODES[activeNode].q, "story");
  });
  $("#storyForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = $("#storyInput").value.trim();
    if (!q || !window.__ai) return;
    $("#storyInput").value = "";
    window.__ai.ask(q, "story"); // the AI answers right here, out loud
  });

  // ---- draw (only while the story is on screen)
  let raf = 0, visible = false, mouth = 0;
  const faceEl = document.querySelector("#storyFace .face") || $("#storyFace");
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) raf = requestAnimationFrame(frame);
  }).observe(section);

  function frame(now) {
    if (!visible) { raf = 0; window.__storyCover = false; return; }
    raf = requestAnimationFrame(frame);
    const t = now / 1000;
    if (window.__storyCover && window.__ai) {
      const m = window.__ai.mouth ? window.__ai.mouth(t) * 0.75 : 0;
      mouth += (m - mouth) * 0.35;
      faceEl.style.setProperty("--m", mouth.toFixed(3));
    }
    const ease = reduce ? 1 : 0.045;
    for (const k in anim) anim[k] += (goal[k] - anim[k]) * (k === "zoom" ? 0.08 : ease);
    userZoom += (userZoomGoal - userZoom) * 0.12;
    activeP += ((activeNode >= 0 ? 1 : 0) - activeP) * 0.05;
    if (!drag) { // keep drifting a little after a flick, then settle
      rot.vy *= 0.94; rot.vx *= 0.9;
      rot.y += rot.vy; rot.x = clamp(rot.x + rot.vx, -1.1, 1.1);
    }
    cam.ry = Math.sin(t * 0.07) * 0.22 + mouse.x * 0.2 + rot.y;
    cam.rx = Math.sin(t * 0.05) * 0.05 + mouse.y * 0.1 + rot.x;
    CX = W / 2; CY = H * (scene >= END ? (W < 700 ? 0.33 : 0.36) : 0.42);

    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "lighter";

    // rays
    const R = Math.hypot(W, H) * 0.6;
    g.save(); g.translate(CX, CY); g.rotate(t * 0.012); g.globalAlpha = anim.rays;
    g.drawImage(RAYS, -R, -R, R * 2, R * 2); g.restore();

    // far stars (they spread out a little as the camera zooms)
    g.fillStyle = "#fff";
    const zs = 0.85 + 0.15 * anim.zoom * userZoom;
    for (const s of bg) {
      g.globalAlpha = s.a * (0.55 + 0.45 * Math.sin(t * s.ts + s.ph));
      g.fillRect(CX + (s.x * W - CX) * zs - mouse.x * 10 * s.d, CY + (s.y * H - CY) * zs - mouse.y * 10 * s.d, s.r, s.r);
    }
    g.globalAlpha = 1;

    // links and paths
    if (anim.link > 0.01) nodeWorld.forEach((n) => dotted(ORIGIN, n, anim.link, `rgba(255,255,255,${0.2 * anim.link})`, 34, 1.1));
    if (anim.youLine > 0.01) dotted(YOU, ORIGIN, anim.youLine, "rgba(95,135,255,0.9)", 30, 1.7);
    if (activeNode >= 0 && activeP > 0.01) dotted(ORIGIN, nodeWorld[activeNode], activeP, "rgba(95,135,255,0.9)", 34, 1.7);

    // sparks
    for (const p of parts) {
      p.x += (p.tx - p.x) * 0.03; p.y += (p.ty - p.y) * 0.03; p.z += (p.tz - p.z) * 0.03;
      const q = proj(p.x + Math.sin(t * 0.6 + p.ph) * 0.006, p.y + Math.cos(t * 0.5 + p.ph) * 0.006, p.z);
      if (q.z < -2.2 || q.x < -60 || q.x > W + 60 || q.y < -60 || q.y > H + 60) continue;
      const size = p.s * 6.5 * Math.min(q.s, 3);
      g.globalAlpha = Math.min(1, p.b * clamp(q.s, 0.25, 1.3) * (0.7 + 0.3 * Math.sin(t * 2 + p.ph)));
      g.drawImage(SPR[p.tint], q.x - size, q.y - size, size * 2, size * 2);
    }
    g.globalAlpha = 1;

    // topic stars with turning wireframes
    nodeWorld.forEach((n, k) => {
      const q = proj(n.x, n.y, n.z);
      nodeScreen[k].x = q.x; nodeScreen[k].y = q.y;
      if (anim.wire < 0.01) return;
      const hot = k === hoverNode || k === activeNode, qs = Math.min(q.s, 2.5);
      const core = (hot ? 16 : 11) * qs;
      g.globalAlpha = anim.wire;
      g.drawImage(SPR[0], q.x - core, q.y - core, core * 2, core * 2);
      g.strokeStyle = `rgba(230,232,245,${(hot ? 0.75 : 0.42) * anim.wire})`;
      g.lineWidth = 1;
      if (n.kind === 2) {
        for (let r = 0; r < 2; r++) {
          g.beginPath();
          g.ellipse(q.x, q.y, (16 + r * 9) * qs, (16 + r * 9) * qs * (0.45 + r * 0.5), t * 0.3 + r, 0, 6.283);
          g.stroke();
        }
      } else {
        const sh = SHAPES[n.kind === 0 ? 0 : (k % 2 ? 1 : 2)], sz = 0.075;
        const ca = Math.cos(t * 0.4 + k), sa = Math.sin(t * 0.4 + k), cb = Math.cos(0.5 + k), sb = Math.sin(0.5 + k);
        const pv = sh.v.map(([x, y, z]) => {
          const X = x * ca - z * sa, Z = x * sa + z * ca, Y = y * cb - Z * sb, Z2 = y * sb + Z * cb;
          return proj(n.x + X * sz, n.y + Y * sz, n.z + Z2 * sz);
        });
        g.beginPath();
        sh.e.forEach(([a, b]) => { g.moveTo(pv[a].x, pv[a].y); g.lineTo(pv[b].x, pv[b].y); });
        g.stroke();
      }
    });

    // the centre (you, the owner)
    const c = proj(0, 0, 0), cqs = Math.min(c.s, 3), cs = (14 + Math.sin(t * 1.6) * 1.5) * cqs * 0.8;
    g.globalAlpha = 1;
    g.drawImage(SPR[0], c.x - cs, c.y - cs, cs * 2, cs * 2);
    if (anim.wire > 0.01) {
      g.strokeStyle = `rgba(255,255,255,${0.22 * anim.wire})`;
      g.beginPath(); g.ellipse(c.x, c.y, 34 * cqs, 34 * cqs, 0, 0, 6.283); g.stroke();
      g.beginPath(); g.ellipse(c.x, c.y, 34 * cqs, 13 * cqs, t * 0.25, 0, 6.283); g.stroke();
    }

    // the visitor
    let yq = null;
    if (anim.you > 0.01) {
      yq = proj(YOU.x, YOU.y, YOU.z);
      const ys = (13 + Math.sin(t * 2.2) * 2) * Math.min(yq.s, 2.5);
      g.globalAlpha = anim.you;
      g.drawImage(BLUE, yq.x - ys * 1.6, yq.y - ys * 1.6, ys * 3.2, ys * 3.2);
      g.drawImage(SPR[1], yq.x - ys * 0.6, yq.y - ys * 0.6, ys * 1.2, ys * 1.2);
    }

    g.globalCompositeOperation = "source-over";
    // topic names on the shapes; they turn with the constellation
    if (anim.label > 0.01) {
      g.textAlign = "center"; g.textBaseline = "top";
      g.font = "500 13px Inter, system-ui, sans-serif";
      NODES.forEach((n, k) => {
        const w = nodeWorld[k], q = proj(w.x, w.y, w.z), hot = k === hoverNode || k === activeNode;
        const depth = clamp(0.55 + (q.s - 0.8) * 1.2, 0.35, 1); // nearer = brighter
        g.globalAlpha = anim.label * (hot ? 1 : depth);
        g.fillStyle = hot ? "#fff" : "rgba(214,216,228,0.85)";
        g.fillText(n.label, q.x, q.y + 30 * Math.min(q.s, 2) + 4);
      });
      g.textAlign = "start";
    }
    g.globalAlpha = 1;

    // vignette
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.75)");
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }

  onScroll();
})();
