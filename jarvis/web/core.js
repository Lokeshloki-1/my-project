// The round core. Its wave is the real microphone level while listening; while speaking it is an animation.
const COLOURS = { idle: "#6d768c", listening: "#7fd4ff", hearing: "#7fd4ff", thinking: "#ffb14a", speaking: "#ffb14a" };

export function drawCore(canvas, getState, getLevel) {
  const c = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let level = 0, turn = 0, before = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const step = Math.min(now - before, 50) / 1000;
    before = now;
    const ratio = devicePixelRatio, w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    }
    const state = getState(), t = still.matches ? 0 : now / 1000;
    const target = state === "speaking" ? 0.35 + 0.25 * Math.sin(t * 7) * Math.sin(t * 2.3) : Math.min(1, getLevel() * 9);
    level += (target - level) * 0.2;
    if (!still.matches) turn += step * (state === "thinking" ? 2.4 : state === "idle" ? 0.12 : 0.35);

    c.setTransform(ratio, 0, 0, ratio, w / 2 * ratio, h / 2 * ratio);
    c.clearRect(-w / 2, -h / 2, w, h);
    c.strokeStyle = c.fillStyle = COLOURS[state];
    const R = Math.min(w, h) * 0.34;

    // heart
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, R * (0.62 + level * 0.3));
    glow.addColorStop(0, COLOURS[state]); glow.addColorStop(0.25, COLOURS[state] + "70"); glow.addColorStop(1, COLOURS[state] + "00");
    c.save(); c.fillStyle = glow; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill(); c.restore();

    // sound wave, bent into a circle
    c.shadowColor = COLOURS[state]; c.shadowBlur = 14;
    for (const [k, alpha] of [[1, 0.95], [-0.7, 0.4]]) {
      c.globalAlpha = alpha; c.lineWidth = 2; c.beginPath();
      for (let i = 0; i <= 240; i++) {
        const a = i / 240 * Math.PI * 2;
        const r = R * (0.66 + k * level * 0.16 * (Math.sin(a * 9 + t * 5) + Math.sin(a * 14 - t * 7)) / 1.5);
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath(); c.stroke();
    }
    c.shadowBlur = 0;

    // turning rings
    const arc = (r, width, from, length, alpha) => {
      c.globalAlpha = alpha; c.lineWidth = width; c.beginPath(); c.arc(0, 0, r, from, from + length); c.stroke();
    };
    for (let i = 0; i < 3; i++) arc(R, 5, turn + i * 2.094, 1.5, 0.9);
    arc(R * 1.1, 1, 0, 6.284, 0.25);
    arc(R * 1.1, 2.5, -turn * 1.6, 0.7, 0.8);
    arc(R * 1.1, 2.5, -turn * 1.6 + 3.1, 0.35, 0.8);
    c.globalAlpha = 0.45; c.lineWidth = 1.5; c.beginPath();
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * Math.PI * 2 + turn * 0.3, far = R * (i % 6 ? 1.24 : 1.3);
      c.moveTo(Math.cos(a) * R * 1.2, Math.sin(a) * R * 1.2); c.lineTo(Math.cos(a) * far, Math.sin(a) * far);
    }
    c.stroke();
    c.globalAlpha = 1;
  }
  requestAnimationFrame(frame);
}
