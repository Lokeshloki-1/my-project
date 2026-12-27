/* LUSY, the second assistant. After Iron Man has gone the screen is black; "Hey Lusy" brings her glass ball to the middle:
   a spark, a wave of light, the ball springs up out of it, then her name. She moves with her voice.
   robot-voice.js listens for her name and answers; this file only draws. The moving ball is lusy/orb.mp4; without it a drawn one is shown. */
window.ROBOT_LUSY = (() => {
  const boot = document.getElementById("boot"), el = document.createElement("div"); el.className = "ai"; el.hidden = true;
  el.innerHTML = '<div class="ai__in" role="img" aria-label="Lusy"><i class="ai__glow"></i><i class="ai__wave"></i><i class="ai__wave"></i><i class="ai__wave"></i><i class="ai__spark"></i><div class="ai__ball"><video muted loop playsinline preload="none" disablepictureinpicture aria-hidden="true"></video></div></div><p class="ai__name" aria-hidden="true">' + [..."LUSY"].map((c, i) => `<span style="--n:${i}">${c}</span>`).join("") + '</p><p class="ai__s" role="status"></p>';
  boot.append(el); const video = el.querySelector("video"), note = el.querySelector(".ai__s"), still = matchMedia("(prefers-reduced-motion: reduce)");
  let on = false, v = 0, raf = 0, gone = 0, ready = false;
  video.muted = true; video.addEventListener("error", () => el.classList.add("plain"));
  const play = () => { if (!on || document.hidden || still.matches) video.pause(); else video.play().catch(() => {}); };
  document.addEventListener("visibilitychange", play); still.addEventListener("change", play); addEventListener("click", () => { if (on && video.paused) play(); });
  // while the screen is black it is fetched, so that she comes at once
  function load() { if (ready) return; ready = true; video.poster = "lusy/orb.jpg"; video.src = "lusy/orb.mp4"; video.preload = "auto"; video.load(); }
  function step() {
    raf = on ? requestAnimationFrame(step) : 0; const T = window.ROBOT_TALK, now = T.now; v += (T.level() - v) * 0.25; el.style.setProperty("--v", v.toFixed(3));
    if (el.dataset.now !== now) el.dataset.now = now; const s = T.trouble; if (note.textContent !== s) note.textContent = s;
  }
  return {
    load, get on() { return on; },
    show() { if (on) return; on = true; load(); clearTimeout(gone); el.classList.remove("off"); el.hidden = true; void el.offsetWidth; el.hidden = false; try { video.currentTime = 0; } catch (_) {} play(); if (!raf) raf = requestAnimationFrame(step); },
    hide(now) { if (!on) return; on = false; el.classList.add("off"); clearTimeout(gone); gone = setTimeout(() => { el.hidden = true; play(); }, now ? 0 : 700); },
  };
})();
