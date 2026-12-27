// The blue hologram. Everything in it shows something real: the outer ring is a clock, the scale on the left and
// the landscape are the microphone's sound now and over the last seconds. Only the wave while speaking is an animation.
const COLOURS = { idle: "#4a9fd0", listening: "#5fd0ff", hearing: "#a5ecff", thinking: "#3f8dff", speaking: "#7fe6ff" };
const ROWS = 16, COLUMNS = 56, FULL = Math.PI * 2, TOP = -Math.PI / 2;
const FONT = 'Bahnschrift, "Segoe UI", system-ui, sans-serif';

function fit(canvas) {
  const ratio = devicePixelRatio, w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
  }
  const c = canvas.getContext("2d");
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  c.clearRect(0, 0, w, h);
  return [c, w, h];
}

// A hill shape that never changes, so only the sound moves the landscape
const hill = (x, z) => Math.abs(Math.sin(x * 0.55 + z * 0.9) + Math.sin(x * 1.31 - z * 0.47) * 0.6 + Math.sin(x * 2.7 + z * 1.7) * 0.35) / 1.95;

export function drawCore(canvas, getState, getLevel) {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const past = new Array(ROWS).fill(0); // loudness, newest first
  let level = 0, turn = 0, before = 0, loudest = 0, row = 0, rowAt = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const step = Math.min(now - before, 50) / 1000;
    before = now;
    const [c, w, h] = fit(canvas);
    const state = getState(), colour = COLOURS[state], t = still.matches ? 0 : now / 1000;
    const heard = Math.min(1, getLevel() * 9);
    const target = state === "speaking" ? 0.35 + 0.25 * Math.sin(t * 7) * Math.sin(t * 2.3) : heard;
    level += (target - level) * 0.2;
    if (!still.matches) turn += step * (state === "thinking" ? 2.4 : state === "idle" ? 0.12 : 0.35);
    loudest = Math.max(loudest, heard);
    if (now - rowAt > 130) { past.unshift(loudest); past.pop(); rowAt = now; loudest = 0; row++; }

    c.strokeStyle = c.fillStyle = colour;
    landscape(c, w, h, (now - rowAt) / 130);
    if (w > 560) soundScale(c, h, heard); // no room beside the core on a narrow screen
    c.translate(w / 2, h * 0.46);
    core(c, Math.min(w * 0.34, h * 0.34), t, colour);
  }

  function landscape(c, w, h, slide) {
    const far = h * 0.7, near = h * 1.02;
    c.lineWidth = 1;
    let last;
    for (let i = ROWS - 1; i >= 0; i--) {
      const z = still.matches ? i : i + Math.min(slide, 1);
      const depth = 1 / (1 + z * 0.28), y = far + (near - far) * (depth - 0.18) / 0.82;
      const points = [];
      for (let x = 0; x <= COLUMNS; x++) {
        const side = Math.abs(x / COLUMNS - 0.5) * 2; // higher at the sides, flat under the core
        const height = (0.1 + 0.2 * side + past[i] * 0.6) * hill(x, still.matches ? i : i - row);
        points.push([w / 2 + (x / COLUMNS - 0.5) * w * (0.75 + depth * 0.9), y - height * h * 0.26 * depth]);
      }
      c.globalAlpha = 0.1 + depth * 0.4;
      c.beginPath();
      for (const [x, py] of points) c.lineTo(x, py);
      if (last) for (let x = 0; x <= COLUMNS; x += 2) { c.moveTo(...last[x]); c.lineTo(...points[x]); }
      c.stroke();
      last = points;
    }
    c.globalAlpha = 1;
  }

  function soundScale(c, h, heard) {
    const top = h * 0.12, high = h * 0.52, x = 26;
    c.font = `11px ${FONT}`; c.textBaseline = "middle";
    for (let i = 0; i <= 20; i++) {
      const y = top + high * (1 - i / 20), on = heard * 20 >= i && heard > 0.02;
      c.globalAlpha = on ? 1 : 0.35;
      c.fillRect(x, y - 1, i % 5 ? 9 : 16, 2);
      if (i % 5 === 0) c.fillText(i * 5, x + 24, y);
    }
    c.globalAlpha = 1;
  }

  function core(c, R, t, colour) {
    const arc = (r, width, from, length, alpha) => {
      c.globalAlpha = alpha; c.lineWidth = width; c.beginPath(); c.arc(0, 0, r, from, from + length); c.stroke();
    };
    // dark glass, so the landscape does not run through the core
    const glass = c.createRadialGradient(0, 0, 0, 0, 0, R * 1.35);
    glass.addColorStop(0, "#04101cf2"); glass.addColorStop(0.8, "#04101cd0"); glass.addColorStop(1, "#04101c00");
    c.save(); c.fillStyle = glass; c.beginPath(); c.arc(0, 0, R * 1.35, 0, FULL); c.fill(); c.restore();

    // light in the middle
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, R * (0.6 + level * 0.3));
    glow.addColorStop(0, "#ffffff"); glow.addColorStop(0.1, colour); glow.addColorStop(0.35, colour + "60"); glow.addColorStop(1, colour + "00");
    c.save(); c.fillStyle = glow; c.beginPath(); c.arc(0, 0, R, 0, FULL); c.fill(); c.restore();

    // web of lines, and a sweep that goes round
    for (const r of [0.2, 0.34, 0.48]) arc(R * r, 1, 0, FULL, 0.35);
    c.globalAlpha = 0.22; c.lineWidth = 1; c.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * FULL;
      c.moveTo(Math.cos(a) * R * 0.2, Math.sin(a) * R * 0.2); c.lineTo(Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6);
    }
    c.stroke();
    const sweep = c.createConicGradient(turn * 2, 0, 0);
    sweep.addColorStop(0, colour + "00"); sweep.addColorStop(0.84, colour + "00"); sweep.addColorStop(1, colour + "90");
    c.save(); c.globalAlpha = 0.8; c.fillStyle = sweep; c.beginPath(); c.arc(0, 0, R * 0.6, 0, FULL); c.arc(0, 0, R * 0.2, 0, FULL, true); c.fill(); c.restore();

    // sound wave, bent into a circle
    c.shadowColor = colour; c.shadowBlur = 16;
    for (const [k, alpha] of [[1, 1], [-0.7, 0.45]]) {
      c.globalAlpha = alpha; c.lineWidth = 2; c.beginPath();
      for (let i = 0; i <= 240; i++) {
        const a = i / 240 * FULL;
        const r = R * (0.68 + k * level * 0.14 * (Math.sin(a * 9 + t * 5) + Math.sin(a * 14 - t * 7)) / 1.5);
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath(); c.stroke();
    }
    c.shadowBlur = 8;
    for (let i = 0; i < 3; i++) arc(R * 0.92, 6, turn + i * FULL / 3, 1.45, 0.85);
    c.shadowBlur = 0;
    arc(R * 0.99, 1, 0, FULL, 0.3);
    arc(R * 0.99, 3, -turn * 1.6, 0.7, 0.8);
    arc(R * 0.99, 3, -turn * 1.6 + 3.1, 0.35, 0.8);

    // the clock: bright marks up to this second, a thick line for the minutes, a dot for the hour
    const d = new Date(), seconds = d.getSeconds(), minutes = d.getMinutes() + seconds / 60, hours = d.getHours() % 12 + minutes / 60;
    c.lineWidth = 2;
    for (let i = 0; i < 60; i++) {
      const a = TOP + i / 60 * FULL, far = R * (i % 5 ? 1.17 : 1.21);
      c.globalAlpha = i <= seconds ? 0.95 : 0.3; c.beginPath();
      c.moveTo(Math.cos(a) * R * 1.12, Math.sin(a) * R * 1.12); c.lineTo(Math.cos(a) * far, Math.sin(a) * far); c.stroke();
    }
    arc(R * 1.06, 4, TOP, minutes / 60 * FULL, 0.75);
    const at = TOP + hours / 12 * FULL;
    c.globalAlpha = 1; c.shadowBlur = 12; c.beginPath(); c.arc(Math.cos(at) * R * 1.06, Math.sin(at) * R * 1.06, 6, 0, FULL); c.fill(); c.shadowBlur = 0;
    c.font = `${Math.max(11, R * 0.085)}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.globalAlpha = 0.85;
    for (const n of [12, 3, 6, 9]) { const a = TOP + n / 12 * FULL; c.fillText(n, Math.cos(a) * R * 1.3, Math.sin(a) * R * 1.3); }
    c.textAlign = "start"; c.globalAlpha = 1;
  }
  requestAnimationFrame(frame);
}

// A small round gauge. part is from 0 to 1.
export function drawGauge(canvas, part) {
  const [c, w, h] = fit(canvas), R = Math.min(w, h) / 2 - 3, from = Math.PI * 0.75, length = Math.PI * 1.5;
  c.translate(w / 2, h / 2);
  c.strokeStyle = "#5fd0ff"; c.lineWidth = 4; c.globalAlpha = 0.2;
  c.beginPath(); c.arc(0, 0, R, from, from + length); c.stroke();
  c.globalAlpha = 1; c.shadowColor = "#5fd0ff"; c.shadowBlur = 6;
  if (part > 0) { c.beginPath(); c.arc(0, 0, R, from, from + length * Math.min(1, part)); c.stroke(); }
  c.shadowBlur = 0; c.globalAlpha = 0.4; c.lineWidth = 1; c.beginPath();
  for (let i = 0; i <= 18; i++) {
    const a = from + length * i / 18;
    c.moveTo(Math.cos(a) * (R - 6), Math.sin(a) * (R - 6)); c.lineTo(Math.cos(a) * (R - (i % 6 ? 9 : 12)), Math.sin(a) * (R - (i % 6 ? 9 : 12)));
  }
  c.stroke(); c.globalAlpha = 1;
}
