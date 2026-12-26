/* The screens round him: once he stands, ten pictures (hud/01.jpg to hud/10.jpg) light up one after another, five on each side.
   Press one and it opens large in the middle; press again, or Escape, and it goes back. They step aside while he moves over them.
   Also here: LUSY, the name at the left while he hangs. It goes when the last wire is cut. */
window.ROBOT_HUD = (() => {
  const boot = document.getElementById("boot"), make = (tag, cls) => { const e = document.createElement(tag); e.className = cls; return e; };
  const NAMES = ["Overview", "Products", "Meet your intelligent AI workforce", "From instructions to actions", "How it works", "Built around your business", "Traditional software vs. AI-powered software", "Why choose our platform?", "Security, privacy and control", "Our vision"];
  const name = make("p", "lusy"); name.textContent = "LUSY"; document.getElementById("boot3d").after(name);
  const file = (i) => `hud/${String(i + 1).padStart(2, "0")}.jpg`, sides = [make("div", "hud hud--l"), make("div", "hud hud--r")];
  const big = make("button", "hudbig hud__c"), pic = document.createElement("img"); big.type = "button"; big.hidden = true; big.append(pic); let from = null;
  NAMES.forEach((n, i) => {
    const b = make("button", "hud__c"), img = document.createElement("img"); b.type = "button"; b.style.setProperty("--i", i); b.setAttribute("aria-label", "Open: " + n); img.src = file(i); img.alt = ""; img.draggable = false; b.append(img); sides[i < 5 ? 0 : 1].append(b);
    b.addEventListener("click", () => { from = b; pic.src = file(i); pic.alt = n; big.setAttribute("aria-label", n + ". Close"); big.hidden = false; big.focus({ preventScroll: true }); });
  });
  boot.append(...sides, big);
  const close = () => { if (big.hidden) return; big.hidden = true; if (from) from.focus({ preventScroll: true }); from = null; };
  big.addEventListener("click", close);
  addEventListener("keydown", (e) => { if (!big.hidden && e.key === "Escape") { close(); e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  let up = false, edge = null; addEventListener("resize", () => { edge = null; });
  return {
    show(on) { if (on === up) return; up = on; edge = null; boot.classList.toggle("huds", on); if (!on) { big.hidden = true; from = null; } },
    // where his hands and feet are now (0 to 1 across the window): a side he reaches into fades
    clear(xs) {
      if (!up || !xs.length) return; edge = edge || [sides[0].getBoundingClientRect().right / innerWidth, sides[1].getBoundingClientRect().left / innerWidth];
      const l = Math.min(...xs) < edge[0], r = Math.max(...xs) > edge[1]; sides[0].classList.toggle("dim", l); sides[1].classList.toggle("dim", r);
    },
  };
})();
