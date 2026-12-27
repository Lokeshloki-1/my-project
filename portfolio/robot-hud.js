/* LUSY, the hologram at the left while he hangs. It goes when the last wire is cut. */
(() => {
  const make = (tag, cls) => { const e = document.createElement(tag); e.className = cls; return e; };
  const name = make("div", "lusy"); name.setAttribute("role", "img"); name.setAttribute("aria-label", "LUSY");
  const letters = [..."LUSY"].map((c, i) => `<text x="50" y="${70 + i * 77}">${c}</text>`).join("");
  name.innerHTML = `<svg viewBox="0 0 100 404" aria-hidden="true"><defs>
    <linearGradient id="lsBeam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#4fd2ff" stop-opacity=".62"/><stop offset=".35" stop-color="#2a9dff" stop-opacity=".2"/><stop offset="1" stop-color="#2a9dff" stop-opacity="0"/></linearGradient>
    <linearGradient id="lsInk" x1="0" y1="0" x2="0" y2="404" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#e9fbff" stop-opacity=".9"/><stop offset=".75" stop-color="#6fd6ff" stop-opacity=".55"/><stop offset="1" stop-color="#2a9dff" stop-opacity=".4"/></linearGradient>
    <radialGradient id="lsPool"><stop offset="0" stop-color="#d8f6ff" stop-opacity=".95"/><stop offset=".3" stop-color="#48bdff" stop-opacity=".6"/><stop offset="1" stop-color="#0a63d8" stop-opacity="0"/></radialGradient>
    <pattern id="lsLines" width="100" height="3.4" patternUnits="userSpaceOnUse"><rect width="100" height="1.7" fill="#fff"/><rect y="1.7" width="100" height="1.7" fill="#777"/></pattern><mask id="lsMask"><rect width="100" height="404" fill="url(#lsLines)"/></mask></defs>
    <path class="lusy__beam" d="M28 370 L2 4 H98 L72 370 Z" fill="url(#lsBeam)"/>
    <ellipse cx="50" cy="374" rx="50" ry="17" fill="url(#lsPool)"/>
    <g fill="none" stroke="#7fe0ff"><ellipse cx="50" cy="374" rx="47" ry="13" stroke-width="1.2"/><ellipse class="lusy__run" cx="50" cy="374" rx="38" ry="10" stroke-width="2" stroke-dasharray="22 9 5 9"/><ellipse cx="50" cy="374" rx="26" ry="6.6" stroke-width="1.4"/><ellipse class="lusy__run lusy__run--b" cx="50" cy="381" rx="49" ry="14" stroke-width=".8" stroke-dasharray="3 6"/></g>
    <g class="lusy__up" fill="#c9f4ff">${[22, 35, 48, 63, 77].map((x, i) => `<circle cx="${x}" cy="364" r="${1 + i % 2 * 0.6}" style="--n:${i}"/>`).join("")}</g>
    <g class="lusy__name"><g class="lusy__glow">${letters}</g><g mask="url(#lsMask)" fill="url(#lsInk)">${letters}</g><g class="lusy__line">${letters}</g></g></svg>`;
  document.getElementById("boot3d").after(name);
})();
