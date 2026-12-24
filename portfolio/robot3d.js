/* =========================================================
   THE ROBOT, live in 3D (three.js).
   robot-model.js holds its shape, 71 bones and the punches; here it gets its
   materials, lights, fog, cables and camera. preloader.js says which moment
   to show; the head and the eyes follow the mouse. The whole body works with
   every punch. warm (0 to 1) turns the background and the light from behind
   orange; foldL and foldR (0 to 1) close the fingers of each hand.
     ROBOT3D.start(canvas)  a promise: true when the robot is ready
     ROBOT3D.draw({ t, dt, now, look, hand, ... })  one picture
========================================================= */
window.ROBOT3D = (() => {
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k);
  const ramp = (t, a, b) => ease(clamp((t - a) / (b - a)));
  const RAD = Math.PI / 180, FPS = 24;
  let R, scene, camera, cv, M, robot, mat, fog, lights, cables, post, quality = 1, slow = 0, seen = 0;

  /* ---------- the packed model ---------- */
  async function unpack() {
    const bytes = Uint8Array.from(atob(window.ROBOT_MODEL), (c) => c.charCodeAt(0)); window.ROBOT_MODEL = null;
    const raw = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer();
    const len = new Uint32Array(raw, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, len))), n = h.verts;
    let at = 4 + len; const u8 = (k) => { const a = new Uint8Array(raw, at, k); at += k; return a; };
    const p = u8(n * 6), nr = u8(n * 3), a = u8(n * 8), si = u8(n * 4), sw = u8(n * 4);
    const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), a1 = new Uint8Array(n * 4), a2 = new Uint8Array(n * 4), idx = new Uint8Array(n * 4), wgt = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) { const j = k * n + i; pos[i * 3 + k] = h.lo[k] + (p[j] | (p[3 * n + j] << 8)) / 65535 * (h.hi[k] - h.lo[k]); nor[i * 4 + k] = nr[j]; }
      for (let k = 0; k < 4; k++) { a1[i * 4 + k] = a[k * n + i]; a2[i * 4 + k] = a[(k + 4) * n + i]; idx[i * 4 + k] = si[k * n + i]; wgt[i * 4 + k] = sw[k * n + i]; }
    }
    const corners = (m) => { const b = u8(m * 12), q = m * 3, o = new Uint32Array(q); let v = 0; for (let i = 0; i < q; i++) { v = (v + (b[i] | (b[q + i] << 8) | (b[2 * q + i] << 16) | (b[3 * q + i] << 24))) | 0; o[i] = v; } return o; };
    const tris = corners(h.tris), hand = corners(h.free);
    return { ...h, pos, nor, a1, a2, idx, wgt, tris, hand, move: new Float32Array(raw.slice(at)) };
  }

  /* ---------- bones: each one's place is stored whole, 8 numbers: move, turn, size ---------- */
  function skeleton(mesh) {
    const bones = M.bones.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; mesh.add(b); return b; });
    mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4()); mesh.frustumCulled = false;
    mesh.pose8 = bones.map(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 }));
  }
  const qa = () => new THREE.Quaternion(), va = () => new THREE.Vector3();
  function sample(mesh, f, lo, hi) {                              // the pose between two stored ones
    f = clamp(f, lo, hi); const a = Math.floor(f), b = Math.min(hi, a + 1), k = f - a, B = M.bones.length, d = M.move;
    mesh.pose8.forEach((o, i) => {
      const x = (a * B + i) * 8, y = (b * B + i) * 8;
      o.p.set(mix(d[x], d[y], k), mix(d[x + 1], d[y + 1], k), mix(d[x + 2], d[y + 2], k));
      T1.fromArray(d, x + 3); T2.fromArray(d, y + 3); o.q.copy(T1).slerp(T2, k); o.s = mix(d[x + 7], d[y + 7], k);
    });
  }
  let T1, T2, V1, V2, ONE;
  const place = (o, v) => v.multiplyScalar(o.s).applyQuaternion(o.q).add(o.p);              // where a rest-pose point is now
  function turnAbout(list, pivot, q) { for (const o of list) { o.p.sub(pivot).applyQuaternion(q).add(pivot); o.q.premultiply(q); } }
  function settle(mesh) { mesh.pose8.forEach((o, i) => { mesh.skeleton.bones[i].matrix.compose(o.p, o.q, V1.set(o.s, o.s, o.s)); }); }

  /* ---------- what it is made of ---------- */
  function material(uniforms) {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.09 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 a1; attribute vec4 a2; varying vec4 v1; varying vec4 v2; varying vec3 vRest; varying float vHigh;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nv1 = a1; v2 = a2; vRest = position; vHigh = (modelMatrix * vec4(transformed, 1.)).y;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        varying vec4 v1; varying vec4 v2; varying vec3 vRest; varying float vHigh;
        uniform vec3 uGlow; uniform float uEye, uTime, uPower, uRaise, uDown;
        float h3(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
        // fine machining, drawn on the shape itself, so it stays sharp however near the camera comes
        float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
        float cut(float d, float w) { float aa = fwidth(d) + 1e-4; return 1. - smoothstep(w - aa, w + aa, d); }
        float box(vec2 p, vec2 c, vec2 h, float round_) { vec2 q = abs(p - c) - h + round_; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - round_; }
        // open: where the casing is away and the works show; plate: the darker armour; gap: the wide joints between pieces
        void frame3(out float open, out float plate, out float gap, out float gear) {
          vec3 p = vRest; vec2 f = vec2(abs(p.x), p.y); float o = 9., a = 9., g = 9.; gear = 0.;
          if (abs(p.x) > .5 && p.y > 7.6 && p.y < 8.6) {                  // a round motor at each temple
            vec2 e = vec2(p.z - .25, p.y - 8.1); float r = length(e); o = min(o, r - .24); g = min(g, abs(r - .3) - .012);
            if (r < .24) gear = sin(atan(e.y, e.x) * 14.) * step(.12, r) * step(r, .21) + step(r, .06) - cut(abs(r - .09), .012) - cut(abs(r - .225), .01);
          }
          if (p.y > 7.15 && p.z > .55) {                                   // face plates: cheek and jaw darker, open slots beside the mouth
            o = min(o, box(f, vec2(.47, 7.6), vec2(.045, .17), .04));
            a = min(a, box(f, vec2(0., 7.2), vec2(.2, .1), .05)); a = min(a, box(f, vec2(.62, 7.86), vec2(.11, .26), .08)); a = min(a, box(f, vec2(0., 9.08), vec2(.09, .28), .05));
          }
          if (p.y > 8.35 && p.z < .35) { a = min(a, box(f, vec2(0., 8.95), vec2(.34, .45), .15)); o = min(o, box(vec2(p.x, p.y), vec2(0., 8.62), vec2(.3, .07), .05)); }
          if (p.y < 6.75 && p.y > 4.2 && p.z > 0.) {                      // chest: the breast plates open down the middle and at the sides
            o = min(o, box(f, vec2(0., 6.12), vec2(.085, .34), .05)); o = min(o, box(f, vec2(0., 5.02), vec2(.2, .34), .08));
            o = min(o, seg(f, vec2(1.02, 6.3), vec2(1.3, 5.45)) - .075);
            a = min(a, box(f, vec2(.62, 6.38), vec2(.3, .11), .08)); a = min(a, box(f, vec2(.62, 5.02), vec2(.3, .3), .1));
            g = min(g, seg(f, vec2(.09, 5.72), vec2(.02, 5.72)) - .01); g = min(g, seg(f, vec2(.12, 5.38), vec2(1.3, 5.2)) - .016); g = min(g, seg(f, vec2(.34, 6.62), vec2(1.12, 6.34)) - .014);
          }
          float aa = .006; open = 1. - smoothstep(-aa, aa, o); plate = 1. - smoothstep(-aa, aa, a);
          g = min(g, abs(o) - .014); g = min(g, abs(a) - .005); gap = 1. - smoothstep(-aa, aa, g);
        }
        void detail(out float groove, out float screw) {
          vec3 p = vRest; vec2 f = vec2(abs(p.x), p.y); float d = 9., s = 9.;
          if (p.y > 7.15 && p.z > .65) {                                   // face: forehead seam, cheek plates, jaw, chin
            d = min(d, seg(f, vec2(0., 8.56), vec2(0., 9.3)));
            d = min(d, seg(f, vec2(.54, 8.08), vec2(.5, 7.9))); d = min(d, seg(f, vec2(.5, 7.9), vec2(.37, 7.62))); d = min(d, seg(f, vec2(.37, 7.62), vec2(.34, 7.38)));
            d = min(d, seg(f, vec2(0., 7.34), vec2(.13, 7.35))); d = min(d, seg(f, vec2(.13, 7.35), vec2(.2, 7.25)));
            d = min(d, seg(f, vec2(.14, 8.43), vec2(.52, 8.43))); d = min(d, seg(f, vec2(.52, 8.43), vec2(.66, 8.25)));
            s = min(s, length(f - vec2(.46, 8.02))); s = min(s, length(f - vec2(.07, 8.72))); s = min(s, length(f - vec2(.55, 8.37)));
          }
          if (p.y > 7.5 && abs(p.x) > .55) { vec2 e = vec2(p.z - .25, p.y - 8.1); float r = length(e); d = min(d, abs(r - .34)); d = min(d, abs(r - .26)); d = min(d, max(abs(e.y), .34 - e.x)); s = min(s, length(e - vec2(-.3, .3))); }
          if (p.y > 8.3 && p.z < .65) d = min(d, abs(p.y - 8.75 - .12 * p.z));                        // round the skull
          if (p.y < 6.75 && p.y > 4.4 && p.z > 0.) {                      // chest: a core in the middle and small plates
            vec2 c = vec2(p.x, p.y - 5.72); float r = length(c); d = min(d, abs(r - .3)); d = min(d, abs(r - .21));
            d = min(d, seg(f, vec2(.26, 5.56), vec2(.8, 5.3))); d = min(d, seg(f, vec2(.8, 5.3), vec2(1.25, 5.42)));
            d = min(d, seg(f, vec2(.55, 6.35), vec2(.95, 6.15))); d = min(d, seg(f, vec2(.95, 6.15), vec2(1.02, 5.95)));
            for (int i = 0; i < 3; i++) d = min(d, seg(f, vec2(.44, 4.95 - float(i) * .09), vec2(.66, 4.95 - float(i) * .09)));
            s = min(s, length(f - vec2(.13, 6.05))); s = min(s, length(f - vec2(.9, 5.55))); s = min(s, length(f - vec2(.34, 5.25)));
          }
          groove = cut(d, .007); screw = s;
        }
`)
        .replace("#include <color_fragment>", `
        int kind = int(floor(v2.w * 8. + .5)); float shell = smoothstep(.55, .72, v1.x), worn = n3(vRest * 2.2) * .5 + n3(vRest * 5.1) * .3 + n3(vRest * 11.) * .2;
        diffuseColor.rgb = mix(mix(vec3(.018, .022, .024), vec3(.36, .37, .37), shell), vec3(.006, .008, .009), v1.y);
        float ro = .12 + shell * .13 + worn * .12, me = .9 - shell * .25;
        vec3 lit = uGlow * (v1.z * 4. + v1.w * .35 + smoothstep(.62, .86, v2.x) * .9) * uPower;
        float groove, sd; detail(groove, sd); float hgt = 0., scr = 0.;
        if (kind == 0) {
          groove *= shell; scr = cut(sd, .022) * shell; float slot = cut(sd, .009) * shell, grain = n3(vec3(vRest.x * 90., vRest.y * 6., vRest.z * 90.)) - .5;      // brushed metal
          float open, plate, gap, gear; frame3(open, plate, gap, gear); open *= shell; plate *= shell * (1. - open); gap *= shell;
          diffuseColor.rgb *= 1. - .82 * groove - .7 * slot; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .22, .23), scr); me = mix(me, 1., scr); ro = mix(ro, .22, scr) + grain * .07 * shell;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.055, .065, .072), plate); me = mix(me, 1., plate); ro = mix(ro, .24, plate);
          float wire = sin(vRest.x * 120. + sin(vRest.y * 9.) * 2.), rung = smoothstep(.3, .8, sin(vRest.y * 75.));     // the works inside: leads and ribs
          float works = abs(vRest.x) > .5 && vRest.y > 7.6 ? gear : wire * .6 + rung * .5;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .035, .04) + max(works, 0.) * vec3(.2, .22, .23), open); me = mix(me, 1., open); ro = mix(ro, .3, open);
          diffuseColor.rgb *= 1. - .9 * gap; ro = mix(ro, .6, gap);
          float rib = vRest.y > 6.55 && vRest.y < 7.3 ? (1. - shell) * sin(vRest.y * 85.) : 0.;                            // a ribbed neck
          hgt = -.012 * groove + .006 * scr - .006 * slot + .00025 * grain * shell + .009 * rib - .026 * open + .012 * open * works - .014 * gap + .006 * plate;
          lit += uGlow * 1.3 * open * cut(abs(abs(vRest.x) - .045), .009) * step(vRest.y, 6.45) * step(5.8, vRest.y) * uPower;      // two lines of light inside the chest
          lit += uGlow * 2.6 * cut(length(vec2(vRest.x, vRest.y - 5.72)), .075) * step(0., vRest.z) * shell * uPower;       // the core
        }
        if (kind == 1) { diffuseColor.rgb = vec3(0.); lit = uGlow * 4. * uPower; me = 0.; }
        if (kind == 2) { diffuseColor.rgb = vec3(0.); lit = vec3(.35, 1., .95) * uEye; me = 0.; }
        if (kind == 3) { diffuseColor.rgb = vec3(.004, .005, .006); ro = .03; me = 0.; }
        if (kind == 4) { diffuseColor.rgb = vec3(.05, .07, .075); ro = .25; me = 1.; }`)
        .replace("#include <roughnessmap_fragment>", "float handy = uDown * smoothstep(4.15, 4.3, abs(vRest.x)); if (kind != 1) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.4, .42, .425), handy); ro = mix(ro, .34, handy); me = mix(me, .72, handy); } lit *= 1. - .8 * handy;\nfloat roughnessFactor = clamp(ro, .03, 1.);")
        .replace("#include <normal_fragment_maps>", `{ vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2)); }`)
        .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\n material.clearcoat *= kind == 3 ? 1. : .12 + .88 * shell;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = me;")
        .replace("#include <opaque_fragment>", `
        float shade = mix(1., v2.y * v2.y, .85); outgoingLight = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular) * shade + lit;
        outgoingLight *= max(max(smoothstep(3.3, 6.3, vHigh), uRaise * smoothstep(1.9, 2.5, vRest.x)), uDown);                       // the chest sinks into the dark
        #include <opaque_fragment>`);
    };
    return m;
  }
  function geometry(index) {
    const g = new THREE.BufferGeometry(), at = (k, a, s, n) => g.setAttribute(k, new THREE.BufferAttribute(a, s, n));
    at("position", M.pos, 3); at("normal", M.nor, 4, true); at("a1", M.a1, 4, true); at("a2", M.a2, 4, true); at("skinIndex", M.idx, 4); at("skinWeight", M.wgt, 4, true);
    g.setIndex(new THREE.BufferAttribute(index, 1)); return g;
  }

  /* ---------- the cables behind; all but two are cut when the power goes ---------- */
  function tube(pts, r) {
    const n = pts.length / 3, S = 7, pos = new Float32Array(n * S * 3), nor = new Float32Array(n * S * 3), ix = [], g = new THREE.BufferGeometry();
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + (j + 1) % S; ix.push(a, a + S, b, b, a + S, b + S); }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, cables.mat); m.frustumCulled = false; m.r = r; bend(m, pts); return m;
  }
  function bend(m, pts) {
    const n = pts.length / 3, S = 7, P = m.geometry.attributes.position, N = m.geometry.attributes.normal, d = V1, u = V2, w = ONE;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3; d.set(pts[b] - pts[a], pts[b + 1] - pts[a + 1], pts[b + 2] - pts[a + 2]).normalize(); u.set(0, 0, 1).cross(d).normalize(); w.copy(d).cross(u);
      for (let j = 0; j < S; j++) { const q = j / S * 6.2832, c = Math.cos(q), s = Math.sin(q), x = u.x * c + w.x * s, y = u.y * c + w.y * s, z = u.z * c + w.z * s, k = i * S + j; N.setXYZ(k, x, y, z); P.setXYZ(k, pts[i * 3] + x * m.r, pts[i * 3 + 1] + y * m.r, pts[i * 3 + 2] + z * m.r); }
    }
    P.needsUpdate = N.needsUpdate = true;
  }
  const TORN = [];
  const HOLD = [];
  function split(c, at) {                                          // the two halves, meeting at point `at`
    for (const m of [c.up, c.low]) if (m) { scene.remove(m); m.geometry.dispose(); }
    c.cut = at; c.up = tube(c.pts.slice(0, at * 3 + 3), 0.07); c.low = tube(c.pts.slice(at * 3), 0.07); c.up.material = c.low.material = cables.thin; c.end = c.pts.slice(at * 3, at * 3 + 3); c.done = 0; scene.add(c.up, c.low);
  }
  // did the mouse cross a wire that is still whole, going from a to b (screen places, 0 to 1)? Then it parts right there
  function slash(ax, ay, bx, by) {
    let parted = false; const side = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
    for (const c of TORN) {
      if (c.k > 0) continue;
      let prev = at(c.pts[0], c.pts[1], c.pts[2]);
      for (let i = 1; i < c.pts.length / 3; i++) {
        const q = at(c.pts[i * 3], c.pts[i * 3 + 1], c.pts[i * 3 + 2]);
        if (side(ax, ay, bx, by, ...prev) * side(ax, ay, bx, by, ...q) < 0 && side(...prev, ...q, ax, ay) * side(...prev, ...q, bx, by) < 0) { split(c, clamp(i, 2, c.pts.length / 3 - 3)); c.hand = 0; c.k = 0.001; parted = true; break; }
        prev = q;
      }
    }
    for (const h of HOLD) {
      if (h.k >= 0) continue;
      const pts = h.p.map((v, i) => (i % 3 === 1 ? v + h.y * ((i - 1) / 3 / (h.p.length / 3 - 1)) : v)), n = pts.length / 3;
      let prev = at(pts[0], pts[1], pts[2]);
      for (let i = 1; i < n; i++) {
        const q = at(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
        if (side(ax, ay, bx, by, ...prev) * side(ax, ay, bx, by, ...q) < 0 && side(...prev, ...q, ax, ay) * side(...prev, ...q, bx, by) < 0) {
          const j = clamp(i, 2, n - 3); scene.remove(h.m); h.k = 0.001; h.from = pts.slice(0, j * 3 + 3); h.up = tube(h.from, 0.16); h.low = tube(pts.slice(j * 3), 0.16); scene.add(h.up, h.low);
          h.foot = pts.slice(j * 3); robot.updateMatrixWorld(true); robot.attach(h.low); parted = true; break;                    // the lower end stays in his back
        }
        prev = q;
      }
    }
    return parted;
  }
  function mend() {
    for (const c of TORN) if (c.hand >= 0) { c.hand = -1; c.k = -1; split(c, c.usual); }
    for (const h of HOLD) if (h.k >= 0) { scene.remove(h.up); robot.remove(h.low); h.up.geometry.dispose(); h.low.geometry.dispose(); h.k = -1; h.y = 99; scene.add(h.m); }
    fallT = -1; if (floor) floor.visible = false; if (legs) legs.group.visible = false;
  }

  /* ---------- the fall: with both thick wires gone his weight takes him down; he hits, bounces, and slumps ---------- */
  const BASE = 1.9, FLOOR = -6, DROP = BASE - (FLOOR + 0.75), GRAV = 40, HIT = Math.sqrt(2 * DROP / GRAV), RISE = HIT + 0.95;      // BASE: his hips; he lands sitting
  let fallT = -1, floor = null, sag = 0, lean = 0, fall = { drop: 0, slump: 0, lag: 0, limp: 0, side: 1, dead: 0 };
  const dropped = () => (fallT >= 0 ? fall.drop : 0);
  const recoil = () => (fallT > 0 ? 16 * Math.min(1, fallT / 0.5) ** 2 : 0);
  function fallStep(now, dt) {
    let cutSide = 0, gone = 0;
    for (const h of HOLD) {
      if (h.k < 0) continue; h.k += dt; gone++; cutSide += h.side;
      const top = h.from, k = h.k, a = -0.45 * h.side * (Math.exp(-k * 1.2) * Math.sin(k * 5.5) + 0.3 * (1 - Math.exp(-k * 2))), o = [];
      for (let i = 0; i < top.length; i += 3) { const dx = top[i] - top[0], dy = top[i + 1] - top[1], q = a * clamp(Math.hypot(dx, dy) / 3), cs = Math.cos(q), sn = Math.sin(q); o.push(top[0] + dx * cs - dy * sn, top[1] + dx * sn + dy * cs, top[i + 2]); }
      const spring = recoil(); if (spring) for (let i = 1; i < o.length; i += 3) o[i] += spring;
      bend(h.up, o);
      const low = h.foot, n = low.length, ox = low[n - 3], oy = low[n - 2], b = -2.5 * h.side * (1 - Math.exp(-k * 2.2) * Math.cos(k * 5)), l = [];     // the end left in his back flops over
      for (let i = 0; i < n; i += 3) { const dx = low[i] - ox, dy = low[i + 1] - oy, q = b * clamp(Math.hypot(dx, dy) / 2.6), cs = Math.cos(q), sn = Math.sin(q); l.push(ox + dx * cs - dy * sn, oy + dx * sn + dy * cs, low[i + 2]); }
      bend(h.low, l);
    }
    const one = gone === 1 ? HOLD.find((h) => h.k >= 0) : null;
    sag += ((one ? 1 : 0) - sag) * Math.min(1, dt * 7); lean += ((one ? cutSide : 0) - lean) * Math.min(1, dt * 7);
    if (gone < 2) { fall = { drop: 0, slump: 0, lag: 0, limp: 0, side: 1, dead: 0, u: -1 }; return; }
    if (fallT < 0) { fallT = 0; fall.side = lean < 0 ? -1 : 1; for (const c of TORN) if (c.hand < 0 && !(c.k > 0)) c.hand = 0; }     // the thin ones cannot take his weight
    fallT += dt;
    const u = fallT - HIT, hop = (s, v) => Math.max(0, v * s - 0.5 * GRAV * s * s);
    fall.u = u; fall.drop = u < 0 ? 0.5 * GRAV * fallT * fallT : DROP - hop(u, 3.6) - hop(u - 0.18, 1.3);
    fall.slump = u < 0 ? 0 : 1 - Math.exp(-u * 4.5) * Math.cos(u * 9);
    fall.lag = u < 0 ? fallT / HIT : Math.exp(-u * 9);
    fall.limp = ramp(fallT, 0, 0.6); fall.dead = u < 0 ? 0 : ramp(u, 0.1, 1.5);
    fall.pitch = 0.24 * fall.slump; fall.bow = 38 * fall.slump - 20 * fall.lag; fall.up = null; fall.rise = 0;
    if (fallT > RISE) {                                           // a short moment on the floor, then he gets up
      const s = fallT - RISE, k = fall.up = getUp(s);
      fall.drop = BASE - (FLOOR + k[1]); fall.slump = k[4]; fall.pitch = k[3]; fall.bow = k[5]; fall.lag = 0;
      fall.rise = ramp(s, 1.2, 3.7); fall.dead *= 1 - ramp(s, 0, 0.5);
    }
  }
  /* ---------- getting up, as a person does it: the head comes up, the hands go to the floor, one leg is pulled in and the
     other swings under him, he kneels, leans a hand on his knee, pushes up over the front foot, and the back foot steps in ---------- */
  const UP = [
    // time, hips: height, forward | lean, slump, head | front foot x y z | back foot x y z | its toes down | front hand: on the knee, hanging | back hand hanging | hands on the floor: x, z
    [0.00, 0.75, 0.00, 0.24, 1.00, 38, 4.30, 0.42, 3.4, 3.60, 0.42, 4.3, 0.0, 0, 0, 0, 3.2, 1.5],
    [0.45, 0.80, 0.00, 0.14, 0.50, 4, 3.30, 0.46, 3.0, 3.70, 0.46, 3.3, 0.0, 0, 0, 0, 3.0, 1.6],
    [1.00, 1.45, 0.45, 0.58, 0.20, -12, 1.60, 0.42, 2.0, 3.40, 0.50, 0.7, 0.2, 0, 0, 0, 2.4, 3.2],
    [1.50, 2.60, 0.45, 0.80, 0.08, -20, 1.45, 0.42, 2.0, 1.80, 1.15, -1.9, 0.9, 0, 0, 0, 2.3, 3.4],
    [2.05, 3.50, 0.10, 0.36, 0.04, 2, 1.45, 0.42, 2.0, 1.30, 1.36, -2.4, 1.0, 1, 0, 1, 2.3, 3.4],
    [2.35, 3.45, 0.20, 0.44, 0.04, 6, 1.45, 0.42, 2.0, 1.30, 1.36, -2.4, 1.0, 1, 0, 1, 2.3, 3.4],
    [2.90, 5.00, 1.00, 0.50, 0.00, -6, 1.45, 0.42, 2.0, 1.32, 1.10, -1.3, 0.7, 0.9, 0.1, 1, 2.3, 3.4],
    [3.40, 6.15, 1.60, 0.20, 0.00, -5, 1.45, 0.42, 2.0, 1.40, 0.95, 0.5, 0.2, 0, 1, 1, 2.3, 3.4],
    [3.85, 6.42, 1.75, -0.04, 0.00, -3, 1.45, 0.42, 2.0, 1.45, 0.42, 1.8, 0.0, 0, 1, 1, 2.3, 3.4],
    [4.40, 6.40, 1.70, 0.00, 0.00, 0, 1.45, 0.42, 2.0, 1.45, 0.42, 1.8, 0.0, 0, 1, 1, 2.3, 3.4]];
  function getUp(s) {                                             // a smooth line through the poses, without a stop at each one
    const n = UP.length; if (s >= UP[n - 1][0]) return UP[n - 1];
    let i = 0; while (i < n - 2 && UP[i + 1][0] <= s) i++;
    const a = UP[i], b = UP[i + 1], h = b[0] - a[0], k = (s - a[0]) / h, k2 = k * k, k3 = k2 * k;
    const slope = (j, c) => { if (j <= 0 || j >= n - 1) return 0; const l = (UP[j][c] - UP[j - 1][c]) / (UP[j][0] - UP[j - 1][0]), r = (UP[j + 1][c] - UP[j][c]) / (UP[j + 1][0] - UP[j][0]); return l * r <= 0 ? 0 : 2 * l * r / (l + r); };
    return a.map((v, c) => (2 * k3 - 3 * k2 + 1) * v + (k3 - 2 * k2 + k) * h * slope(i, c) + (3 * k2 - 2 * k3) * b[c] + (k3 - k2) * h * slope(i + 1, c));
  }
  function bodyFall() {
    const s = fall.slump, q = new THREE.Quaternion().setFromAxisAngle(v3([1, 0, 0]), (fall.pitch || 0) + 0.05 * sag).multiply(T1.setFromAxisAngle(V1.set(0, 0, 1), -0.17 * fall.side * s - 0.11 * lean));
    const pivot = v3([0, BASE, 0]), move = pivot.clone().sub(pivot.clone().applyQuaternion(q));
    robot.quaternion.premultiply(q); robot.position.add(move); robot.position.y -= fall.drop + 0.25 * sag; robot.position.x += 0.2 * lean; if (fall.up) robot.position.z += fall.up[2];
    robot.updateMatrixWorld(true);
  }
  /* ---------- his legs: hips, thighs, shins and feet, seen when he comes down ---------- */
  let legs = null;
  const THIGH = 3.2, SHIN = 3.2;
  function turned(profile, m, S = 24) {                                   // a solid turned on a lathe: [radius, height] from bottom to top
    const pos = [], ix = [], g = new THREE.BufferGeometry();
    profile.forEach(([r, y]) => { for (let j = 0; j <= S; j++) { const q = j / S * 6.2832; pos.push(Math.cos(q) * r, y, Math.sin(q) * r); } });
    for (let i = 0; i < profile.length - 1; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ix); g.computeVertexNormals();
    const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; return o;
  }
  // an armour plate: a flat outline (x, y), pushed out to a given thickness, its face a little smaller than its back
  function plate(outline, z0, z1, m, inset = 0.86) {
    const n = outline.length, cx = outline.reduce((a, p) => a + p[0], 0) / n, cy = outline.reduce((a, p) => a + p[1], 0) / n;
    const back = outline.map(([x, y]) => [x, y, z0]), face = outline.map(([x, y]) => [cx + (x - cx) * inset, cy + (y - cy) * inset, z1]), pos = [];
    for (let i = 0; i < n; i++) { const k = (i + 1) % n; pos.push(...back[i], ...back[k], ...face[k], ...back[i], ...face[k], ...face[i]); }
    for (let i = 1; i < n - 1; i++) pos.push(...face[0], ...face[i], ...face[i + 1], ...back[0], ...back[i + 1], ...back[i]);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); g.computeVertexNormals();
    const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; return o;
  }
  function legsBuild() {
    const metal = (color, roughness) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.95, side: THREE.DoubleSide, flatShading: true });
    const steel = metal(0x9aa2a4, 0.28), gun = metal(0x3c464c, 0.32), pale = metal(0xc3cbcd, 0.4), black = metal(0x0b0f11, 0.3);
    const group = new THREE.Group(), add = (o) => { group.add(o); return o; }, part = (...list) => { const g = new THREE.Group(); for (const o of list) g.add(o); return g; };
    const squash = (o, x, z) => { o.scale.set(x, 1, z); return o; };
    const ball = (r, m) => { const o = add(new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), m)); o.castShadow = true; return o; };
    const smooth = new Map(), lathe = (profile, m) => { if (!smooth.has(m)) { const c = m.clone(); c.flatShading = false; smooth.set(m, c); } return turned(profile, smooth.get(m), 20); };
    const side = (s) => {
      const x = (list) => list.map(([a, b]) => [a * s, b]);      // the same plate, mirrored for the other leg
      // thigh: hip at 0, knee at 3
      const thigh = part(squash(lathe([[0, 0.25], [0.42, 0.3], [0.66, 0.6], [0.72, 1.3], [0.62, 2.0], [0.56, 2.45], [0.4, 2.75], [0, 2.8]], steel), 1, 0.9),
        plate(x([[-0.42, 0.55], [0.5, 0.5], [0.6, 1.5], [0.36, 2.45], [-0.3, 2.45], [-0.52, 1.6]]), 0.4, 0.78, steel),
        plate(x([[0.56, 0.45], [0.9, 0.7], [0.86, 1.6], [0.62, 2.15], [0.52, 1.4]]), -0.2, 0.3, gun),
        plate(x([[-0.26, 2.15], [0.3, 2.15], [0.24, 2.6], [-0.2, 2.6]]), 0.45, 0.72, gun));
      // shin: knee at 0, ankle at 3; a calf that swells and a flared cuff over the boot
      const shin = part(squash(lathe([[0, 0.15], [0.36, 0.2], [0.52, 0.6], [0.58, 1.15], [0.42, 1.95], [0.33, 2.35], [0.4, 2.45], [0, 2.5]], steel), 1, 0.95),
        squash(lathe([[0.3, 2.25], [0.46, 2.35], [0.6, 2.85], [0.56, 2.95], [0.3, 2.95]], pale), 1.05, 1),
        plate(x([[-0.36, 0.3], [0.36, 0.3], [0.44, 0.85], [0.1, 2.05], [-0.1, 2.05], [-0.44, 0.85]]), 0.3, 0.68, gun),
        plate([[-0.06, 1.95], [0.06, 1.95], [0.06, 2.4], [-0.06, 2.4]], 0.25, 0.47, pale),
        plate(x([[0.42, 0.45], [0.74, 0.6], [0.7, 1.5], [0.46, 1.8]]), -0.35, 0.18, steel),
        plate([[-0.035, 0.9], [0.035, 0.9], [0.035, 1.25], [-0.035, 1.25]], 0.66, 0.71, black, 1));
      for (let i = 0; i < 3; i++) for (const y of [0.5, 1.05]) shin.add(plate(x([[0.56, y + i * 0.13], [0.8, y + 0.05 + i * 0.13], [0.8, y + 0.11 + i * 0.13], [0.56, y + 0.06 + i * 0.13]]), 0.18, 0.26, pale, 1));
      // the knee cap: a pale surround with a raised dark boss, facing forward
      const cap = part(plate([[-0.5, -0.1], [-0.34, 0.46], [0.34, 0.46], [0.5, -0.1], [0.24, -0.5], [-0.24, -0.5]], -0.15, 0.22, pale),
        plate([[-0.3, -0.12], [-0.2, 0.24], [0.2, 0.24], [0.3, -0.12], [0.16, -0.42], [-0.16, -0.42]], 0.2, 0.42, gun, 0.78));
      // the boot: ankle at the origin, toes toward +z
      const slab = (outline, half, m, inset) => { const o = plate(outline, -half, half, m, inset); o.rotation.y = -Math.PI / 2; return o; };     // outline is (z, y)
      const boot = part(slab([[-0.55, -0.34], [1.15, -0.34], [1.15, -0.08], [0.62, 0.14], [0.2, 0.4], [-0.45, 0.4]], 0.5, steel, 0.9),
        slab([[0.82, -0.3], [1.42, -0.3], [1.38, -0.06], [0.9, 0.08]], 0.44, gun, 0.9), slab([[-0.72, -0.34], [-0.36, -0.34], [-0.36, 0.18], [-0.66, 0.08]], 0.44, gun, 0.92),
        slab([[-0.72, -0.46], [1.42, -0.46], [1.46, -0.32], [-0.74, -0.32]], 0.53, black, 0.98));
      return { s, hip: ball(0.55, black), knee: ball(0.42, black), ankle: ball(0.3, black), thigh: add(thigh), shin: add(shin), cap: add(cap), boot: add(boot) };
    };
    const pelvis = add(lathe([[0, 1.15], [0.55, 1.25], [1.15, 1.75], [1.3, 2.3], [1.12, 3.0], [0.9, 3.5], [0, 3.6]], steel)), belt = add(lathe([[1.2, 2.0], [1.34, 2.12], [1.34, 2.38], [1.22, 2.5]], black));
    group.visible = false; scene.add(group); legs = { group, pelvis, belt, L: side(1), R: side(-1) };
  }
  function legsMove() {
    legs.group.visible = fallT >= 0; if (fallT < 0) return;
    for (const o of [legs.pelvis, legs.belt]) { o.position.copy(robot.position); o.quaternion.copy(robot.quaternion); o.scale.set(1, 1, 0.68); }
    const facing = (y, front) => { const z = front.clone().addScaledVector(y, -front.dot(y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); };
    const lay = (o, a, b, len, front) => { const d = b.clone().sub(a); o.position.copy(a); o.scale.set(1, d.length() / len, 1); o.quaternion.copy(facing(d.normalize(), front)); };
    const p = ramp(fallT, HIT * 0.35, HIT + 0.15);
    for (const g of [legs.L, legs.R]) {
      const s = g.s, hip = robot.localToWorld(v3([s * 0.85, BASE, 0.1]));
      // hanging straight at first; the feet strike the floor, slide out, and the knees give
      const foot = v3([hip.x + s * 0.3, Math.max(FLOOR + 0.42, hip.y - 6.1), hip.z + 0.3]).lerp(v3([s * (s === fall.side ? 4.3 : 3.6), FLOOR + 0.42, s === fall.side ? 3.4 : 4.3]), p);
      const k = fall.up, front = s === fall.side, free = k ? ramp(fallT - RISE, 0.45, 1.5) : 0, toes = k && !front ? k[12] : 0;
      if (k) { const c = front ? 6 : 9; foot.set(s * k[c], FLOOR + Math.max(0.42, k[c + 1]), k[c + 2]); }
      const to = foot.clone().sub(hip), dist = clamp(to.length(), 0.5, THIGH + SHIN - 0.02); to.normalize(); foot.copy(hip).addScaledVector(to, dist);
      const a = (THIGH * THIGH - SHIN * SHIN + dist * dist) / (2 * dist), out = v3([s * 0.45, 0.8, 0.6]).lerp(v3([s * 0.16, 0, 1]), free); out.addScaledVector(to, -out.dot(to)).normalize();
      const knee = hip.clone().addScaledVector(to, a).addScaledVector(out, Math.sqrt(Math.max(0, THIGH * THIGH - a * a)));
      lay(g.thigh, hip, knee, 3, out); lay(g.shin, knee, foot, 3, out);
      g.hip.position.copy(hip); g.knee.position.copy(knee); g.ankle.position.copy(foot);
      g.at = knee; g.out = out; g.cap.position.copy(knee).addScaledVector(out, 0.42); g.cap.quaternion.copy(facing(hip.clone().sub(foot).normalize(), out));
      const ahead = v3([s * 0.4, 0.25 * p, 1]).lerp(v3([s * 0.2, 0, 1]), free).lerp(v3([s * 0.08, -0.75, 0.65]), toes).normalize();
      g.boot.quaternion.copy(facing(v3([0, 1, 0]).addScaledVector(ahead, -ahead.y).normalize(), ahead)); g.boot.position.copy(foot); g.boot.position.y += 0.04;
    }
  }
  // the arms lose their strength: they float up as he drops, then fall and rest on the floor
  function limpArms(now) {
    const w = fall.limp; if (w <= 0) return;
    const J0 = M.joints, k = fall.up, back = robot.quaternion.clone().invert(), turnBack = (a) => v3(a).normalize().applyQuaternion(back);
    for (const side of ["L", "R"]) {
      const s = side === "L" ? 1 : -1, flip = (a) => v3([s * a[0], a[1], a[2]]), Sr = flip(J0.shoulder), Er = flip(J0.elbow), Wr = flip(J0.wrist), front = s === fall.side;
      const fingers = M.fold[side].fingers, mid = v3(fingers[2][1][1]).sub(v3(fingers[2][0][1])).normalize(), palm = v3(fingers[2][0][2]).cross(mid).normalize();
      const up = 2.6 * (1 - ramp(fallT, HIT, HIT + 0.4)), over = fall.u > 0 ? Math.exp(-fall.u * 7) * Math.sin(fall.u * 20) * 0.25 : 0;
      const hand = robot.pose8[M.bones.indexOf("wrist." + side)], knee = k && front ? clamp(k[13]) : 0, hang = k ? clamp(front ? k[14] : k[15]) : 0;
      // where the wrist goes, in the room: on the floor, on his knee, or hanging from the shoulder by its own weight
      const target = v3([s * (3.2 + (front ? 0.2 : 0)), FLOOR + 0.55 + Math.max(0, DROP - fall.drop) + up + Math.abs(over), front ? 1.9 : 1.1]);
      if (k) { const m = ramp(fallT - RISE, 0, 0.4), lift = Math.sin(clamp((fallT - RISE - 0.35) / 0.6) * Math.PI) * 0.45; target.lerp(v3([s * k[16], FLOOR + 0.55 + lift, k[17]]), m); target.y = FLOOR + 0.55 + lift; }
      const leg = legs[side], shoulder = robot.localToWorld(place(robot.pose8[M.bones.indexOf("upperarm01." + side)], Sr.clone()));
      if (knee) target.lerp(leg.at.clone().addScaledVector(leg.out, 0.35).add(V1.set(s * 0.1, 0.75, -0.35)), knee);
      const sway = Math.sin(now * 1.1 + s) * 0.05; if (hang) target.lerp(V1.copy(shoulder).add(V2.set(s * 0.62, -4.88, 0.42 + sway)), hang);
      const W = place(hand, Wr.clone()).lerp(robot.worldToLocal(target), w);
      // the hand: flat on the floor, cupped over the knee, or at his side with the thumb to the front
      const dir = turnBack([s * 0.3, -0.35, 1]).lerp(turnBack([-s * 0.1, -0.75, 0.75]), knee).lerp(turnBack([-s * 0.05, -1, 0.1]), hang).normalize();
      const face = turnBack([-s * 0.15, -1, -0.3]).lerp(turnBack([-s * 0.1, -0.7, -0.7]), knee).lerp(turnBack([-s * 0.85, 0, -0.5]), hang);
      face.addScaledVector(dir, -face.dot(dir)).normalize();
      const qh = turnTo(mid, palm, dir, face), elbow = turnBack([s, 0.25, -0.45]).lerp(turnBack([s * 0.8, 0.1, -0.7]), knee).lerp(turnBack([s * 0.35, 0, -1]), hang);
      pose(side, Sr, Er, Wr, W, hand.q.clone().slerp(qh, w), palm, elbow, w);
      const big = 1 + 0.14 * w, hands = new RegExp("^(wrist|metacarpal|finger).*\\." + side + "$"), at = place(hand, Wr.clone());
      M.bones.forEach((n, i) => { if (!hands.test(n)) return; const b = robot.pose8[i]; b.s = big; b.p.copy(at).sub(V1.copy(Wr).multiplyScalar(big).applyQuaternion(b.q)); });
      // relaxed fingers: each a little more bent than the one before, never quite still
      const soft = [[14, 24, 14], [8, 14, 10], [16, 34, 26]], mixed = (j) => mix(mix(soft[1][j], soft[2][j], knee), soft[0][j], hang);
      fingers.forEach((finger, i) => curlFinger(finger, [0, 1, 2].map((j) => w * (i ? mixed(j) * (0.75 + 0.17 * i) + Math.sin(now * 0.9 - i * 0.7) * 1.5 : [mix(8, -16, hang), mix(10, 6, hang), 14][j]))));
    }
  }
  // the floor he lands on: dark and a little glossy, a pool of light, his shadow, and darkness all round
  function floorBuild() {
    const m = new THREE.ShaderMaterial({ transparent: true, uniforms: { near: { value: 0 }, ahead: { value: 0 }, tint: { value: new THREE.Vector3(0.012, 0.05, 0.13) } },
      vertexShader: "varying vec3 w; void main() { vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
      fragmentShader: `varying vec3 w; uniform float near, ahead; uniform vec3 tint;
        float h(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5); }
        float n(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
        void main() { float d = length(w.xz * vec2(1., 1.25)); float pool = exp(-d * d / 34.); vec2 under = w.xz - vec2(0., ahead);
          float grain = .75 + .3 * n(w.xz * 1.7) + .2 * n(w.xz * 6.);
          float shade = 1. - near * .85 * exp(-pow(length(under * vec2(.42, .7)), 4.) * .5);
          vec3 c = tint * pool * grain * shade * 1.5 + .0015;
          gl_FragColor = vec4(c, 1. - smoothstep(9., 17., d)); }` });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), m); o.rotation.x = -Math.PI / 2; o.position.y = FLOOR; o.visible = false; scene.add(o); return o;
  }
  function hold(y) {                                              // the lower ends go where the shoulders go
    for (const h of HOLD) { if (h.k >= 0 || Math.abs(h.y - y) < 0.002) continue; h.y = y; const n = h.p.length / 3; bend(h.m, h.p.map((v, i) => (i % 3 === 1 ? v + y * ((i - 1) / 3 / (n - 1)) : v))); }
  }
  let cutting = 0, cutCount = 0;
  function tear(t, dt) {
    cutting = t < 7.3 ? 0 : Math.max(cutting + dt, (t - 8.9) * 6); cutCount = 0;
    for (const c of TORN) {
      if (c.hand >= 0) c.hand += dt; const k = c.hand >= 0 ? c.hand : t < 7.3 ? -1 : cutting - 0.3 - c.order * 0.6; c.k = k; if (k > 0) cutCount++; if (k <= 0 && c.done === 0) continue; if (k > 3 && c.done === 3) continue; c.done = k <= 0 ? 0 : k > 3 ? 3 : 1;
      const p = c.pts, cut = c.cut, swing = k > 0 ? 0.5 * c.side * (Math.exp(-k * 1.1) * Math.sin(k * 6) + 0.25 * (1 - Math.exp(-k * 3))) : 0, fall = k > 0 ? -2.7 * c.side * (1 - Math.exp(-2.6 * k * k)) : 0;
      const part = (from, to, ox, oy, ang) => { const o = []; for (let i = from; i <= to; i++) { const dx = p[i * 3] - ox, dy = p[i * 3 + 1] - oy, a = ang * clamp(Math.hypot(dx, dy) / 3), cs = Math.cos(a), sn = Math.sin(a); o.push(ox + dx * cs - dy * sn, oy + dx * sn + dy * cs, p[i * 3 + 2]); } return o; }, n = p.length / 3;
      const gone = ramp(k, 0.35, 1.4), shift = (o, y) => (y ? o.map((v, i) => (i % 3 === 1 ? v + y : v)) : o);
      const up = shift(part(0, cut, p[0], p[1], swing), 8 * gone + recoil()), low = shift(part(cut, n - 1, p[n * 3 - 3], p[n * 3 - 2], fall), -10 * gone - dropped()); c.up.visible = c.low.visible = gone < 1;
      bend(c.up, up); bend(c.low, low); c.end = up.slice(-3);
    }
  }

  /* ---------- the reactor in his chest: a metal ring, ten coils and a white core; it dies with him and lights again ---------- */
  const HEART = [0, 5.55, 1.23];
  let reactor;
  function reactorBuild() {
    // the 3D library here is a small one: rings are made like the wires, discs are flattened balls, coils are flat plates
    const flat = () => new THREE.ShaderMaterial({ uniforms: { col: { value: new THREE.Vector3() } }, vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "uniform vec3 col; void main() { gl_FragColor = vec4(col, 1.); }" });
    const g = new THREE.Group(), glow = flat(), core = flat();
    const metal = new THREE.MeshStandardMaterial({ color: 0x1c2228, roughness: 0.28, metalness: 0.95 }), copper = new THREE.MeshStandardMaterial({ color: 0xa8622c, roughness: 0.32, metalness: 0.9 });
    const put = (o, z = 0, x = 0, y = 0, turn = 0) => { o.position.set(x, y, z); o.rotation.z = turn; g.add(o); return o; };
    const ring = (r, thick, m, z) => { const pts = []; for (let i = 0; i <= 56; i++) { const a = i / 56 * 6.2832; pts.push(Math.cos(a) * r, Math.sin(a) * r, 0); } const o = tube(pts, thick); o.material = m; return put(o, z); };
    const disc = (r, m, z) => { const o = put(new THREE.Mesh(new THREE.SphereGeometry(r, 40, 12), m), z); o.scale.z = 0.08; return o; };
    const plate = (w, h, m, z, x, y, turn) => put(new THREE.Mesh(new THREE.PlaneGeometry(w, h), m), z, x, y, turn);
    disc(0.43, metal, -0.02); ring(0.43, 0.06, metal, 0.03); ring(0.35, 0.014, glow, 0.04);
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832, x = Math.cos(a) * 0.27, y = Math.sin(a) * 0.27; plate(0.11, 0.13, copper, 0.045, x, y, a); plate(0.018, 0.15, metal, 0.05, x, y, a); }
    ring(0.185, 0.028, glow, 0.055); disc(0.14, core, 0.055);
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.2832 + 1.5708; plate(0.14, 0.022, metal, 0.08, Math.cos(a) * 0.1, Math.sin(a) * 0.1, a); }
    const lamp = new THREE.PointLight(0x8ff4ff, 0, 2.6, 2); lamp.position.z = 0.45; g.add(lamp);
    g.glow = glow; g.core = core; g.lamp = lamp; robot.add(g); return g;
  }
  function reactorMove(now, off, since) {
    const o = parts.chest; place(o, reactor.position.set(...HEART)); reactor.quaternion.copy(o.q).multiply(T1.setFromAxisAngle(V1.set(1, 0, 0), -0.38)); reactor.scale.setScalar(o.s);
    const beat = 0.85 + 0.15 * Math.sin(now * 3.2), power = mix(1, 0.1 + 0.08 * Math.max(0, Math.sin(now * 19)), off) * beat + Math.exp(-since * 7) * 0.6;
    reactor.glow.uniforms.col.value.set(0.25 * power, 2.1 * power, 2.6 * power); reactor.core.uniforms.col.value.set(2.4 * power, 3.6 * power, 4 * power); reactor.lamp.intensity = 2.2 * power;
  }

  /* ---------- a studio all round, seen only as reflections ---------- */
  function studio(top, side, floor) {
    const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { top: { value: new THREE.Color(...top) }, side: { value: new THREE.Color(...side) }, floor: { value: new THREE.Color(...floor) } },
      vertexShader: "varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec3 d; uniform vec3 top, side, floor;
        float box(vec3 n, vec3 at, vec2 half_, float soft) { vec3 z = normalize(at), x = normalize(cross(vec3(0., 1., 0.), z)), y = cross(z, x); float f = dot(n, z); if (f <= 0.) return 0.; vec2 p = vec2(dot(n, x), dot(n, y)) / f;
          vec2 q = smoothstep(half_ + soft, half_ - soft, abs(p)); return q.x * q.y; }
        void main() { vec3 n = normalize(d); vec3 c = vec3(.004, .009, .011) + floor * pow(max(0., -n.y), 2.) * .5;
          c += top * (box(n, vec3(-.5, .8, .7), vec2(.45, .25), .1) * 2.4 + box(n, vec3(.2, 1., .1), vec2(.8, .12), .08) * 1.2);
          c += side * (box(n, vec3(1., .1, -.25), vec2(.09, .9), .05) * 3. + box(n, vec3(-1., .1, -.25), vec2(.09, .9), .05) * 3. + box(n, vec3(.75, -.1, .65), vec2(.035, .7), .02) * 1.3);
          c += side * .12 * pow(max(0., -n.z), 3.);
          gl_FragColor = vec4(c, 1.); }` });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), m)); const g = new THREE.PMREMGenerator(R), t = g.fromScene(s, 0.01).texture; g.dispose(); return t;
  }
  let envs;

  /* ---------- the pistons and leads of the neck, from the jaw down to the chest ---------- */
  const NECK = [  // where on the head, where on the chest, how far it bows out, thickness
    [[0.2, 7.55, 0.78], [0.52, 6.62, 0.66], 0.1, 0.045], [[0.42, 7.72, 0.42], [0.78, 6.66, 0.34], 0.12, 0.06], [[0.06, 7.45, 0.82], [0.13, 6.55, 0.8], 0.05, 0.028]];
  let neck3 = [];
  function neckBuild() {
    const metal = new THREE.MeshStandardMaterial({ color: 0x1a2123, roughness: 0.22, metalness: 1 }), rubber = new THREE.MeshStandardMaterial({ color: 0x05080a, roughness: 0.35, metalness: 0.3 });
    for (const s of [-1, 1]) NECK.forEach(([a, b, bow, r], i) => {
      const m = tube(new Array(30).fill(0).map((_, k) => (k % 3 === 1 ? k * 0.01 : 0)), r); m.material = i === 1 ? metal : rubber; m.castShadow = true; scene.add(m);
      neck3.push({ m, a: new THREE.Vector3(a[0] * s, a[1], a[2]), b: new THREE.Vector3(b[0] * s, b[1], b[2]), bow, s });
    });
  }
  function neckMove() {
    robot.updateMatrixWorld(true);
    const head = parts.head, chest = parts.chest, pts = new Array(30);
    for (const n of neck3) {
      const a = place(head, va().copy(n.a)).applyMatrix4(robot.matrixWorld), b = place(chest, va().copy(n.b)).applyMatrix4(robot.matrixWorld);
      for (let i = 0; i < 10; i++) { const k = i / 9, o = Math.sin(k * Math.PI) * n.bow; pts[i * 3] = mix(a.x, b.x, k) + o * n.s * 0.5; pts[i * 3 + 1] = mix(a.y, b.y, k); pts[i * 3 + 2] = mix(a.z, b.z, k) + o; }
      bend(n.m, pts);
    }
  }

  /* ---------- the set ---------- */
  function build() {
    T1 = qa(); T2 = qa(); V1 = va(); V2 = va(); ONE = va();
    scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(32, 1, 0.5, 60);
    mat = { uGlow: { value: new THREE.Vector3(0.05, 0.85, 0.78) }, uEye: { value: 3 }, uTime: { value: 0 }, uPower: { value: 1 }, uRaise: { value: 0 }, uDown: { value: 0 } };
    robot = new THREE.SkinnedMesh(geometry(M.tris), material(mat)); skeleton(robot); robot.castShadow = robot.receiveShadow = true; scene.add(robot);
    // lights: a soft box in front, one behind each shoulder, a big weak one below
    THREE.RectAreaLightUniformsLib.init();
    const box = (x, y, z, tx, ty, tz, size) => { const l = new THREE.RectAreaLight(0xffffff, 1, size, size); l.position.set(x, y, z); l.lookAt(tx, ty, tz); scene.add(l); return l; };
    lights = { key: box(-5.5, 13, 6.5, 0, 7.7, 0.5, 2.6), right: box(5, 8.5, -1.6, 0, 7.7, 0.5, 2.5), left: box(-5.5, 8.5, -1.6, 0, 7.7, 0.5, 2.5), fill: box(3, 5, 9, 0, 6, 1, 4), warm: box(5.2, 8.4, 2.6, 0, 7.7, 0.6, 1.8) };
    const sp = lights.spot = new THREE.SpotLight(0xffffff, 1, 0, 0.42, 0.6, 2); sp.position.set(-5.5, 13, 6.5); sp.target.position.set(0, 7, 0.8); sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); sp.shadow.camera.near = 4; sp.shadow.camera.far = 18; sp.shadow.bias = -0.0004; sp.shadow.normalBias = 0.02; sp.shadow.radius = 9; sp.shadow.blurSamples = 14; scene.add(sp, sp.target);
    lights.fist = new THREE.PointLight(0x40ffed, 0, 0, 2); lights.fist.position.set(-1, 7.4, 4.7); scene.add(lights.fist);
    // mist
    fog = new THREE.ShaderMaterial({ depthWrite: false, uniforms: { col: { value: new THREE.Vector3() }, amt: { value: 0.42 }, flare: { value: 0 }, time: mat.uTime },
      vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec2 p; uniform vec3 col; uniform float amt, flare, time;
        float h(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5); } float n(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
        void main() { vec2 w = p + vec2(time * .12, 0.); float s = n(w * .28) * .5 + n(w * .6) * .27 + n(w * 1.3) * .15 + n(w * 2.7) * .08; vec2 e = (p - vec2(.5, .4)) / vec2(10., 4.8);
          float g = max(0., 1. - length(e) * .8); g *= g * 1.5; vec2 f = p - vec2(4.6, 2.); float b = pow(max(0., 1. - length(f) / 4.2), 1.7);
          gl_FragColor = vec4(col * amt * g * (.3 + .55 * s) + vec3(1., .33, .12) * b * flare * (.7 + .5 * s), 1.); }` });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), fog); back.position.set(0, 6.6, -9); scene.add(back);
    // cables
    cables = { mat: new THREE.MeshStandardMaterial({ color: 0x030405, roughness: 0.55, metalness: 0.25 }), thin: new THREE.MeshStandardMaterial({ color: 0x8fa6b0, roughness: 0.3, metalness: 0.85, emissive: 0x0a1c20 }) };
    TORN.length = 0;
    // four thin wires, to be cut in turn: left, right, left, right. Top end, lower end, height of the cut
    [[-5.2, -2.9, 9.2], [5.2, 2.9, 9.0], [-3.2, -1.6, 9.5], [3.2, 1.6, 9.3]].forEach(([top, foot, high], order) => {
      const p = [], N = 24, x = Math.sign(top);
      for (let i = 0; i <= N; i++) { const k = i / N, bow = Math.sin(k * Math.PI); p.push(mix(top, foot, k) + 0.4 * x * bow, mix(13.6, 3.2, k), mix(-3.2, -2.4, k) - 0.3 * bow); }
      const c = { pts: p, cut: 0, side: x < 0 ? 1 : -1, order, done: 0, hand: -1 }; while (p[c.cut * 3 + 1] > high) c.cut++;
      c.usual = c.cut; TORN.push(c); split(c, c.cut);
    });
    // two thick wires that are never cut: they run into the shoulders and hold him up
    HOLD.length = 0;
    for (const x of [-1, 1]) {
      const A = [1.7 * x, 13.2, -2.2], B = [0.3 * x, 5.4, -0.7], p = [], N = 24;
      for (let i = 0; i <= N; i++) { const k = i / N; for (let a = 0; a < 3; a++) p.push(mix(A[a], B[a], k)); }
      const m = tube(p, 0.16); HOLD.push({ m, p, y: 0, side: x, k: -1 }); scene.add(m);
    }
    J = {}; for (const k in M.joints) J[k] = new THREE.Vector3(...M.joints[k]);
    const ix = (n) => M.bones.indexOf(n); parts = { neck: [robot.pose8[ix("neck01")], robot.pose8[ix("neck02")], robot.pose8[ix("neck03")]].filter(Boolean), head: robot.pose8[ix("head")], eyeL: robot.pose8[ix("eyeL")], eyeR: robot.pose8[ix("eyeR")], chest: robot.pose8[["spine01", "spine02", "spine03"].map(ix).find((i) => i >= 0)] };
    torso = M.bones.map((n) => share(n));
    envs = { orange: studio([1, 0.86, 0.68], [1, 0.36, 0.05], [0.25, 0.07, 0.01]), teal: studio([0.9, 0.95, 0.95], [0.1, 0.75, 0.72], [0.02, 0.2, 0.2]), blue: studio([0.6, 0.72, 0.95], [0.14, 0.34, 0.9], [0.3, 0.12, 0.05]) };
    neckBuild(); reactor = reactorBuild(); floor = floorBuild(); legsBuild(); composer();
  }
  let J, parts;

  /* ---------- the finish: film colours, glow, dark corners ---------- */
  function composer() {
    const vs = "varying vec2 uv0; void main() { uv0 = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }";
    const film = THREE.ShaderChunk.tonemapping_pars_fragment.replace(/#ifndef saturate[\s\S]*?#endif/, "#define saturate(a) clamp(a, 0., 1.)") + `
      vec3 film(vec3 c) { c = AgXToneMapping(c); c = pow(max(c, 0.), vec3(1. / 2.2)); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.12); return clamp(pow(max(c, 0.), vec3(1.32)) * 1.06, 0., 1.); }`;
    const sm = (f, u) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: "varying vec2 uv0;\n" + f, uniforms: u, depthTest: false, depthWrite: false });
    const U = (v) => ({ value: v }), exposure = U(1.27);
    post = { cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad: new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc: new THREE.Scene(), size: "",
      bright: sm("uniform sampler2D a;\n" + film + "void main() { vec3 h = clamp(film(texture2D(a, uv0).rgb) - .62, 0., 1.) * 1.6; h.r *= .35; gl_FragColor = vec4(h, 1.); }", { a: U(null), toneMappingExposure: exposure }),
      blur: sm("uniform sampler2D a; uniform vec2 d; void main() { vec4 c = texture2D(a, uv0) * .227; c += (texture2D(a, uv0 + d * 1.385) + texture2D(a, uv0 - d * 1.385)) * .3162; c += (texture2D(a, uv0 + d * 3.231) + texture2D(a, uv0 - d * 3.231)) * .0703; gl_FragColor = c; }", { a: U(null), d: U(new THREE.Vector2()) }),
      back: sm("uniform sampler2D a, depth; uniform float focus, near, far; void main() { float z = near * far / (far - texture2D(depth, uv0).x * (far - near)); float w = smoothstep(focus + 1.3, focus + 3., z) + .0001; gl_FragColor = vec4(texture2D(a, uv0).rgb * w, w); }", { a: U(null), depth: U(null), focus: U(9), near: U(0.5), far: U(60) }),
      last: sm("uniform sampler2D a, soft, depth, b0, b1, b2; uniform float focus, near, far;\nuniform float time, corner, black, warm, show, asp;\n" + film + `void main() {
        float z = near * far / (far - texture2D(depth, uv0).x * (far - near));      // how far this point is: what is behind goes soft
        vec4 s = texture2D(soft, uv0); vec3 c = film(mix(texture2D(a, uv0).rgb, s.rgb / max(s.a, .0001), smoothstep(focus + 1.3, focus + 6., z))); vec3 g = texture2D(b0, uv0).rgb * .5 + texture2D(b1, uv0).rgb * .6 + texture2D(b2, uv0).rgb * .75; c = 1. - (1. - c) * (1. - clamp(g, 0., 1.));
        vec2 e = (uv0 - .5) * 2.; c *= 1. - clamp((length(e * vec2(.8, .75)) - .45) * corner, 0., .92);
        c = 1. - (1. - c) * (1. - warm * vec3(.95, .42, .13) * .5 * pow(max(0., 1. - length((uv0 - vec2(.93, .42)) * vec2(1., .8)) / .8), 1.6));
        c *= 1. - black; c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5) - .5) * .022; gl_FragColor = vec4(c * show, 1.); }`, { a: U(null), soft: U(null), depth: U(null), focus: U(9), near: U(0.5), far: U(60), b0: U(null), b1: U(null), b2: U(null), time: U(0), corner: U(1.05), black: U(0), warm: U(0), show: U(1), asp: U(1), toneMappingExposure: exposure }) };
    post.sc.add(post.quad); post.quad.frustumCulled = false;
  }
  function targets(w, h) {
    const key = w + "x" + h; if (post.size === key) return; post.size = key; R.setSize(w, h, false);
    for (const k of ["main", "dof", "dof2", "t0", "s0", "t1", "s1", "t2", "s2"]) if (post[k]) post[k].dispose();
    const rt = (a, b, o) => new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    post.main = rt(w, h, { type: THREE.HalfFloatType, depthBuffer: true, samples: quality < 0.6 ? 0 : 4, depthTexture: new THREE.DepthTexture(w, h) });
    post.dof = rt(w / 2, h / 2, { type: THREE.HalfFloatType }); post.dof2 = rt(w / 2, h / 2, { type: THREE.HalfFloatType });
    [4, 10, 28].forEach((k, i) => { post["t" + i] = rt(w / k, h / k); post["s" + i] = rt(w / k, h / k); });
  }
  function pass(m, to) { post.quad.material = m; R.setRenderTarget(to || null); R.render(post.sc, post.cam); }

  /* ---------- light and camera for each moment ---------- */
  const COL = (r, g, b) => new Float32Array([r, g, b]);
  //            key          , rims             , fill            , warm, mist colour     , mist, flare
  const LOOK = { far: [35.8, COL(1, .95, .9), 35.7, COL(.12, .9, .88), 2.4, COL(.3, .85, .95), 0, COL(.015, .42, .43), .42, 0], close: [9, COL(1, .95, .9), 24, COL(.12, .9, .88), 2.6, COL(.3, .85, .95), 24, COL(.015, .42, .43), .22, .10],
    dark: [6, COL(.72, .84, 1), 46, COL(.16, .42, 1), 2.6, COL(.3, .55, 1), 0, COL(.03, .17, .5), .5, .85], blue: [11, COL(.72, .84, 1), 46, COL(.16, .42, 1), 3.4, COL(.3, .55, 1), 9, COL(.03, .17, .5), .5, .28] };
  const blend = (a, b, k) => (k <= 0 ? a : k >= 1 ? b : a.map((v, i) => (typeof v === "number" ? mix(v, b[i], k) : v.map((x, j) => mix(x, b[i][j], k)))));
  // the same light in orange: as bright, another colour
  const orange = (c, w) => { const l = c[0] * 0.3 + c[1] * 0.5 + c[2] * 0.2; return c.map((v, i) => mix(v, l * [1.85, 0.78, 0.2][i], w)); };
  function light(t, T, since, w) {
    const WHITE = 0;                                             // the light from the front keeps its colour
    let L = blend(LOOK.far, LOOK.close, ramp(t, T.near, 5.7)); L = blend(L, LOOK.dark, ramp(t, T.cut, T.cut + 0.3)); L = blend(L, LOOK.blue, ramp(t, T.blue, T.wake));
    const set = (l, i, c) => { l.intensity = i; if (c) l.color.setRGB(...orange(c, l === lights.key || l === lights.spot || l === lights.fill ? WHITE : w), THREE.LinearSRGBColorSpace); }, sh = R.shadowMap.enabled ? 0.55 : 0;
    set(lights.key, L[0] * (1 - sh), L[1]); set(lights.spot, L[0] * 6.76 * sh, L[1]); set(lights.right, L[2], L[3]); set(lights.left, L[2], L[3]); set(lights.fill, L[4], L[5]); lights.warm.color.setRGB(1, 0.42, 0.14, THREE.LinearSRGBColorSpace); lights.warm.intensity = L[6] + 26 * ramp(t, T.warm, T.warm + 0.5);
    lights.fist.intensity = 9 * Math.exp(-since * 8);
    fog.uniforms.col.value.fromArray(Array.from(L[7], (v, i) => mix(v, [0.95, 0.27, 0.012][i], w))); fog.uniforms.amt.value = L[8] * (1.35 + 0.35 * w); fog.uniforms.flare.value = L[9];
  }
  const VIEW = {};                                                // tangents of half the picture's height and width
  function frame(w, h) { const a = w / h; if (a >= 16 / 9) { VIEW.x = 0.51; VIEW.y = 0.51 / a; } else if (a >= 1) { VIEW.y = 0.2867; VIEW.x = 0.2867 * a; } else { VIEW.x = 0.41; VIEW.y = 0.41 / a; } VIEW.tall = a < 1; }
  function film(t, T, px, py, jolt, now) {
    const s = VIEW.tall ? 0.25 : 1, K = [[T.near, -.35, 7.35, 9.9, -.35, 7.05], [5.7, .9 * s, 7.75, VIEW.tall ? 8.6 : 7.1, .72 * s, 7.45], [7.25, .9 * s, 7.8, VIEW.tall ? 8.4 : 6.9, .72 * s, 7.45], [T.cut + .55, .1, 7.3, 9.7, 0, 7.45], [T.blue, 0, 7.2, 9.4, .1, 7.3], [T.wake + .2, 1 * s, 7.55, VIEW.tall ? 9.2 : 8.2, .85 * s, 7.2], [T.end, .9 * s, 7.5, VIEW.tall ? 9 : 7.9, .8 * s, 7.2]];
    let i = 1; while (i < K.length - 1 && K[i][0] < t) i++; const a = K[i - 1], b = K[i], k = ramp(t, a[0], b[0]), v = a.map((q, j) => mix(q, b[j], k)), close = (9.9 - v[3]) / 3;
    camera.position.set(v[1] + px * 0.42 + Math.sin(now * 71) * jolt * 0.05, v[2] - py * 0.2 + Math.cos(now * 83) * jolt * 0.04, v[3] - jolt * 0.16 - 0.25 * clamp(t / T.near) * (1 - clamp(close)));
    camera.fov = 2 * Math.atan(VIEW.y) / RAD; camera.aspect = VIEW.x / VIEW.y; camera.updateProjectionMatrix(); camera.lookAt(v[4] + px * 0.1, v[5], 0);
    if (fallT >= 0) {                                             // step back and look down, to see him land
      const f = ramp(fallT, 0, 0.8), hit = fallT > HIT ? Math.exp(-(fallT - HIT) * 8) : 0;
      camera.position.lerp(V1.set(px * 0.6, 1.6 - py * 0.3, VIEW.tall ? 36 : 23), f); camera.position.x += Math.sin(now * 67) * hit * 0.14; camera.position.y += Math.cos(now * 79) * hit * 0.2;
      const r = fall.rise || 0; camera.position.y += 0.6 * r; camera.position.z += (VIEW.tall ? 9 : 7) * r;
      camera.lookAt(mix(v[4], 0, f), mix(mix(v[5], -2.2, f), 0.8, r), 0);
    }
    camera.updateMatrixWorld();
  }

  /* ---------- the punching arm: the fist is held up high beside the head, forearm upright, and hammers into the glass ---------- */
  // places on a 16:9 screen, and how far from the camera: held up, drawn back, and where each punch lands
  const HIGH = [0.33, 0.23, 7.4], BACK = [0.25, 0.3, 9], LAND = [[0.34, 0.5, 3.2], [0.39, 0.56, 3.1], [0.37, 0.52, 2.8]];
  let menace = 0;                                                 // the head goes down and the eyes glare while the fist is up
  const drive = (s) => (s <= 0 ? Math.pow(clamp((s + 0.13) / 0.13), 2) : 1);   // the fist speeds up all the way into the glass
  function punch(P) {
    const w = P ? ramp(P.s, -0.45, -0.22) * (1 - ramp(P.s, 0.36, 0.82)) : 0; menace = w; if (w <= 0) return;
    const s = P.s, back = ramp(s, -0.34, -0.16) * (1 - ramp(s, -0.13, -0.02)), strike = drive(s) * (1 - ramp(s, 0.09, 0.42)), land = LAND[P.i];
    const flip = (a) => v3([-a[0], a[1], a[2]]), J0 = M.joints, Sr = flip(J0.shoulder), Er = flip(J0.elbow), Wr = flip(J0.wrist), Pr = flip(J0.palm);
    const fingers = M.fold.R.fingers, mid = v3(fingers[2][1][1]).sub(v3(fingers[2][0][1])).normalize(), palm = v3(fingers[2][0][2]).cross(mid).normalize();
    const bone = (n) => robot.pose8[M.bones.indexOf(n)], hand = bone("wrist.R");
    robot.updateMatrixWorld(true);
    const at = (k) => HIGH[k] + back * (BACK[k] - HIGH[k]) + strike * (land[k] - HIGH[k]), depth = at(2);
    const want = v3([(at(0) - 0.5) * 1.02 * depth, -(at(1) - 0.5) * 0.5734 * depth, -depth]).applyMatrix4(camera.matrixWorld); robot.worldToLocal(want);
    const local = (a, b, k) => v3(a).lerp(v3(b), k).normalize().applyQuaternion(camera.quaternion).applyQuaternion(T1.copy(robot.quaternion).invert());
    const dir = local([0.12, 1, 0.05], [0.3, 0.75, 0.55], strike), face = local([1, 0, 0.02], [0.75, -0.45, -0.5], strike);
    face.addScaledVector(dir, -face.dot(dir)).normalize();
    const qh = turnTo(mid, palm, dir, face), wrist = want.sub(Pr.clone().sub(Wr).applyQuaternion(qh)), W = place(hand, Wr.clone()).lerp(wrist, w);
    pose("R", Sr, Er, Wr, W, hand.q.clone().slerp(qh, w), palm, v3([-0.55, -0.75, 0.7]), w);
  }
  // shoulder, elbow and hand in one piece: the wrist goes to W, the elbow follows from the two lengths of the arm and bends toward `out`
  function pose(side, Sr, Er, Wr, W, qHand, palm, out, k) {
    const bone = (n) => robot.pose8[M.bones.indexOf(n)];
    const S = place(bone("upperarm01." + side), Sr.clone()), L1 = Sr.distanceTo(Er), L2 = Er.distanceTo(Wr), to = W.clone().sub(S), dist = clamp(to.length(), Math.abs(L1 - L2) + 0.05, L1 + L2 - 0.01);
    to.normalize(); W.copy(S).addScaledVector(to, dist);
    const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist); out.addScaledVector(to, -out.dot(to)).normalize();
    const E = S.clone().addScaledVector(to, a).addScaledVector(out, Math.sqrt(Math.max(0, L1 * L1 - a * a)));
    const set = (name, q, from, at) => { const b = bone(name); if (!b) return; b.p.lerp(at.clone().sub(from.clone().applyQuaternion(q)), k); b.q.slerp(q, k); b.s = mix(b.s, 1, k); };
    const front = v3([0, 0, 1]), face = palm.clone().applyQuaternion(qHand), qu = turnTo(Er.clone().sub(Sr), front, E.clone().sub(S), front), qf = turnTo(Wr.clone().sub(Er), palm, W.clone().sub(E), face);
    set("upperarm01." + side, qu, Sr, S); set("lowerarm01." + side, qf, Er, E); set("lowerarm02." + side, qf, Er, E);
    const hands = new RegExp("^(wrist|metacarpal|finger).*\\." + side + "$");
    M.bones.forEach((n) => { if (!hands.test(n)) return; const b = bone(n); if (b) { b.q.copy(qHand); b.s = 1; b.p.copy(W).sub(Wr.clone().applyQuaternion(qHand)); } });
  }

  /* ---------- the body in every punch: it draws back, throws itself in, and rocks to rest ---------- */
  const PIVOT = [0, 4.6, 0], FORCE = [0.85, 1, 1.3];
  let torso;                                                      // how much of this each bone takes: the hand on the glass stays there
  const share = (n) => (!n.endsWith(".L") ? 1 : /^(wrist|finger|metacarpal)/.test(n) ? 0 : n.startsWith("lowerarm") ? 0.3 : n.startsWith("upperarm") ? 0.7 : 1);
  function blow(P) {
    let back = 0, in_ = 0, whip = 0;
    if (P) {
      const s = P.s, k = FORCE[P.i];
      back = k * ramp(s, -0.45, -0.15) * (1 - ramp(s, -0.13, 0));
      in_ = k * (s <= 0 ? drive(s) : Math.exp(-s * 3.4) * Math.cos(s * 10) * (1 - ramp(s, 0.5, 0.85)));
      if (s > 0 && s < 0.85) whip = k * Math.exp(-s * 5) * Math.sin(s * 15) * (1 - ramp(s, 0.5, 0.85));
    }
    return { turn: (in_ * 29 - back * 24) * RAD, bow: (in_ * 15 - back * 7) * RAD, roll: (in_ * 10 - back * 8) * RAD, fwd: in_ * 0.6 - back * 0.32, down: in_ * 0.32 - back * 0.05, whip: whip * 14 * RAD, hit: in_ };
  }
  function work(b) {
    const q = new THREE.Quaternion().setFromAxisAngle(V1.set(0, 1, 0), b.turn).multiply(T1.setFromAxisAngle(V1.set(1, 0, 0), b.bow)).multiply(T1.setFromAxisAngle(V1.set(0, 0, 1), b.roll));
    const pivot = new THREE.Vector3(...PIVOT), part = new THREE.Quaternion(), none = new THREE.Quaternion();
    robot.pose8.forEach((o, i) => { const k = torso[i]; if (!k) return; part.copy(none).slerp(q, k); o.p.sub(pivot).applyQuaternion(part).add(pivot); o.q.premultiply(part); o.p.z += b.fwd * k; o.p.y -= b.down * k; });
  }

  /* ---------- the fingers fold: each joint turns, and the joints after it ride along ---------- */
  function fold(side, k, tight = 0) {
    if (tight > 0.002) {                                          // first lay the fingers flat on the hand, so the fist closes cleanly
      const hand = robot.pose8[M.bones.indexOf("wrist." + side)];
      if (hand) for (const finger of M.fold[side].fingers) for (const [name, head] of finger) {
        const o = robot.pose8[M.bones.indexOf(name)]; if (!o) continue;
        const joint = place(o, new THREE.Vector3(...head)).lerp(place(hand, new THREE.Vector3(...head)), tight);      // blend where the joint is, and turn about it
        o.q.slerp(hand.q, tight); o.s = mix(o.s, hand.s, tight); o.p.set(0, 0, 0); o.p.copy(joint.sub(place(o, new THREE.Vector3(...head))));
      }
      k = mix(k, 1, tight);
    }
    if (!(k > 0.002)) return;
    const hand = M.fold[side].fingers, V = (a) => new THREE.Vector3(...a), along = (n) => V(hand[n][1][1]).sub(V(hand[n][0][1])).normalize();
    const mid = along(2), palm = V(hand[2][0][2]).cross(mid).normalize(); let index;          // where the index finger's middle joint ends up
    for (const n of [1, 2, 3, 4, 0]) {                            // the thumb last: it wraps over the others
      const finger = hand[n], q = new THREE.Quaternion(), t = new THREE.Vector3();                  // the turn and shift collected down the finger, in rest space
      finger.forEach(([name, head, axis, deg], j) => {
        const full = tight && n ? [92, 108, 78][j] : tight ? [8, 42, 58][j] : deg;       // a fist closes further than the soft fold
        const r = new THREE.Quaternion().setFromAxisAngle(V1.fromArray(axis), mix(deg, full, tight) * k * RAD), c = V(head);
        if (j === 0 && tight) {                                   // fingers come side by side; the thumb crosses in front of them
          const aim = n ? mid.clone() : index.clone().addScaledVector(palm, 0.09).sub(c).normalize();
          const side_by = new THREE.Quaternion().setFromUnitVectors(along(n), aim); r.multiply(new THREE.Quaternion().slerp(side_by, tight * (n ? 0.85 : 1)));
        }
        t.add(c.clone().sub(c.clone().applyQuaternion(r)).applyQuaternion(q)); q.multiply(r);
        if (n === 1 && j === 1) index = V(head).applyQuaternion(q).add(t);
        const o = robot.pose8[M.bones.indexOf(name)]; if (!o) return;
        o.p.add(V2.copy(t).multiplyScalar(o.s).applyQuaternion(o.q)); o.q.multiply(q);
      });
    }
  }
  /* ---------- his own arm comes up at the end: shoulder, elbow and hand in one piece, and it moves as if
     he is still alive: it rises shaking, the closed fingers open one by one, then they keep stirring ---------- */
  let armUp = 0; const opened = [0, 0, 0, 0, 0];                     // how far each finger has opened
  const v3 = (a) => new THREE.Vector3(...a);
  const turnTo = (a, an, b, bn) => {                                  // the turn that lays direction a on b, with a's side an toward bn
    const m = (d, n) => { const x = d.clone().normalize(), z = x.clone().cross(n).normalize(); return new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z); };
    return new THREE.Quaternion().setFromRotationMatrix(m(b, bn).multiply(m(a, an).transpose()));
  };
  function curlFinger(finger, degs) {                                // each joint turns toward the palm, the ones after ride along
    const q = new THREE.Quaternion(), t = new THREE.Vector3();
    finger.forEach(([name, head, axis], j) => {
      const r = new THREE.Quaternion().setFromAxisAngle(V1.fromArray(axis), degs[j] * RAD), c = v3(head);
      t.add(c.clone().sub(c.clone().applyQuaternion(r)).applyQuaternion(q)); q.multiply(r);
      const o = robot.pose8[M.bones.indexOf(name)]; if (!o) return;
      o.p.add(V2.copy(t).multiplyScalar(o.s).applyQuaternion(o.q)); o.q.multiply(q);
    });
  }
  function raise(t, T, now, o) {
    const up = ramp(t, T.wake + 0.05, T.wake + 0.75); armUp = up; mat.uRaise.value = up;
    if (up <= 0) { opened.fill(0); return; }
    const bone = (n) => robot.pose8[M.bones.indexOf(n)], Sr = v3(M.joints.shoulder), Er = v3(M.joints.elbow), Wr = v3(M.joints.wrist), Pr = v3(M.joints.palm);
    const fingers = M.fold.L.fingers, mid = v3(fingers[2][1][1]).sub(v3(fingers[2][0][1])).normalize(), palm = v3(fingers[2][0][2]).cross(mid).normalize();
    // where the palm should be, seen from the camera, and how the hand stands there
    const d = 6.5, want = v3([(o.handX + o.lookX * 0.09) * VIEW.x * d, -(o.handY - 0.1 + o.lookY * 0.09) * VIEW.y * d, -d]).applyMatrix4(camera.matrixWorld);
    robot.updateMatrixWorld(true); robot.worldToLocal(want);
    const eye = robot.worldToLocal(camera.position.clone()).sub(want).normalize();
    const lean = Math.sin(now * 0.8) * 0.05 + o.swayX * 0.6, fingerUp = v3([0.12 + lean, 1, 0.05 + o.swayY]).normalize();
    const face = eye.clone().addScaledVector(fingerUp, -eye.dot(fingerUp)).normalize(), qh = turnTo(mid, palm, fingerUp, face);
    const wrist = want.clone().sub(Pr.clone().sub(Wr).applyQuaternion(qh));
    const shake = 4 * up * (1 - up) * 0.035;                          // unsteady on the way up
    wrist.x += Math.sin(now * 11) * shake; wrist.y += Math.sin(now * 8) * shake + Math.sin(now * 1.1) * 0.04;
    const hand = bone("wrist.L"), now_at = place(hand, Wr.clone()), W = now_at.lerp(wrist, up);
    const rest = bone("wrist.L").q.clone().slerp(qh, up);
    pose("L", Sr, Er, Wr, W, rest, palm, v3([1, -0.12, 0.25]), 1);
    // fingers: a fist on the way up that opens one finger after another, then small movements; the first one taps
    fingers.forEach((finger, i) => {
      if (t > T.wake + 0.35 + i * 0.12) opened[i] = Math.min(1, opened[i] + o.dt * (opened[0] > 0.2 * i || !i ? 0.75 : 0)); else opened[i] = Math.max(0, opened[i] - o.dt * 0.75);
      const shut = 1 - ease(opened[i]), stir = (0.5 + 0.5 * Math.sin(now * 0.8 - i * 0.8)) * up, tap = i === 1 ? o.tap : 0;
      curlFinger(finger, [0, 1, 2].map((j) => shut * (i ? [70, 80, 50] : [25, 35, 40])[j] + stir * (i ? [5, 7, 5] : [2, 4, 4])[j] + tap * [18, 15, 9][j]));
    });
  }
  // both hands drift a little after the mouse: the hand moves whole, the forearm less and less toward the elbow
  const DRIFT = [[/^(wrist|metacarpal|finger)/, 1], [/^lowerarm02/, 0.75], [/^lowerarm01/, 0.4], [/^upperarm/, 0.1]];
  function follow(o) {
    const back = T1.copy(robot.quaternion).invert(), move = new THREE.Vector3(o.lookX * 0.45, -o.lookY * 0.3, 0).applyQuaternion(camera.quaternion).applyQuaternion(back);
    M.bones.forEach((n, i) => {
      const side = n.slice(-2); if (side !== ".L" && side !== ".R") return;
      const part = DRIFT.find((d) => d[0].test(n)); if (part) robot.pose8[i].p.addScaledVector(move, part[1] * (side === ".R" ? 1 - menace : 1 - 0.7 * armUp));
    });
  }
  // the raised hand on the screen (palm and middle finger tip), or null when it is down
  function held() { return armUp < 0.6 ? null : palms()[1]; }
  // where each palm is on the screen now: 0 to 1
  function palms() {
    const seen = (v) => { v.applyMatrix4(robot.matrixWorld).project(camera); return { x: v.x / 2 + 0.5, y: 0.5 - v.y / 2 }; };
    return ["R", "L"].map((s) => {
      const F = M.fold[s].fingers, o = robot.pose8[M.bones.indexOf(F[1][0][0])], end = F[2][2], tip = new THREE.Vector3(...end[1]).multiplyScalar(2).sub(new THREE.Vector3(...F[2][1][1]));
      return { side: s, ...seen(place(o, new THREE.Vector3(...M.fold[s].palm))), tip: seen(place(robot.pose8[M.bones.indexOf(end[0])], tip)) };
    });
  }

  // where the punching fist is on the screen
  function fist() { const v = place(robot.pose8[M.bones.indexOf("wrist.R")], new THREE.Vector3(-M.joints.palm[0], M.joints.palm[1], M.joints.palm[2])).applyMatrix4(robot.matrixWorld).project(camera); return { x: v.x / 2 + 0.5, y: 0.5 - v.y / 2 }; }

  // while the glass holds, he stands as on the first screen, both hands on it; the stored movement takes over after that
  let still = [];
  function pose8At(t, near) {
    const k = ramp(t, 3.9, near);
    if (k >= 1) return sample(robot, t * FPS, 0, M.frames - 1);
    if (k <= 0) return sample(robot, 0, 0, M.frames - 1);
    sample(robot, 0, 0, M.frames - 1); robot.pose8.forEach((o, i) => { const h = still[i] || (still[i] = { p: o.p.clone(), q: o.q.clone() }); h.p.copy(o.p); h.q.copy(o.q); h.s = o.s; });
    sample(robot, t * FPS, 0, M.frames - 1); robot.pose8.forEach((o, i) => { const h = still[i]; o.p.lerpVectors(h.p, o.p, k); o.q.slerp(h.q, 1 - k); o.s = mix(h.s, o.s, k); });
  }

  let ex = 0, ey = 0;
  function draw(o) {
    const { t, T, now, dt, lookX, lookY, since, hard } = o, jolt = Math.exp(-since * 9) * hard;
    frame(o.w, o.h); fallStep(now, o.dt); film(t, T, o.px, o.py, jolt, now); light(t, T, since, o.warm);
    // the stored movement, then breath, a hanging head, and the mouse
    pose8At(t, T.near);
    const b = blow(o.punch); work(b); punch(o.punch); fold("R", o.foldR, clamp(menace * 1.6)); fold("L", o.foldL);
    const hang = ramp(t, T.cut + 0.15, T.cut + 0.85) * (1 - ramp(t, T.wake, T.word + 0.1)), tired = Math.max(hang, clamp((t - 3.75) / 0.6) * (1 - ramp(t, T.near, 5.4))), free1 = 1 - 0.55 * tired;
    const alive = 1 - fall.limp * (1 - (fall.rise || 0)), yaw = lookX * 30 * free1 * alive * RAD - b.turn * 0.5, lift = ramp(t, T.wake + 0.1, T.wake + 1.05), bow = (lookY * 15 * free1 * (1 - 0.6 * lift) * (1 - 0.8 * menace) - 13 * lift + hang * 36 + 10 * menace + Math.sin(now * 1.1) * 0.7) * RAD * (1 - 0.7 * fall.limp) + b.whip * (1 - 0.6 * menace) + (fall.bow || 0) * RAD, tilt = -lookX * 3 * alive * RAD + b.hit * 6 * RAD + (4 * lift - 4 * menace) * RAD - (22 * fall.side * fall.slump + 9 * lean) * RAD;
    const q = (k) => T1.setFromAxisAngle(V1.set(0, 1, 0), yaw * k).multiply(T2.setFromAxisAngle(V1.set(1, 0, 0), bow * k)).multiply(T2.setFromAxisAngle(V1.set(0, 0, 1), tilt * k)).clone();
    const { neck, head, eyeL, eyeR } = parts, top = [head, eyeL, eyeR], base = place(neck[0], V2.copy(J.neck)).clone();
    neck.forEach((n, i) => turnAbout([n], base, q(0.1 * (i + 1)))); turnAbout(top, base, q(0.3)); turnAbout(top, place(head, V2.copy(J.head)).clone(), q(0.7));
    ex += (lookX - ex) * Math.min(1, dt * 14); ey += (lookY - ey) * Math.min(1, dt * 14);                      // the eyes are quicker than the head
    for (const e of ["eyeL", "eyeR"]) turnAbout([parts[e]], place(parts[e], V2.copy(J[e])).clone(), T1.setFromAxisAngle(V1.set(0, 1, 0), clamp(o.toX - ex * 0.4, -0.8, 0.8) * 0.62).multiply(T2.setFromAxisAngle(V1.set(1, 0, 0), clamp(o.toY - ey * 0.4, -0.8, 0.8) * 0.34 - 0.17 * menace)).clone());
    raise(t, T, now, o); follow(o); settle(robot); scene.environment = o.warm > 0.5 ? envs.orange : t > T.cut + 0.15 ? envs.blue : envs.teal; scene.environmentIntensity = mix(0.75, 0.3, ramp(t, T.cut, T.blue) * (1 - ramp(t, T.blue, T.wake))); robot.position.y = Math.sin(now * 1.7) * 0.012 - 0.75 * ramp(t, T.cut + 0.1, T.blue - 0.2) * (1 - ramp(t, T.wake - 0.3, T.word)); robot.rotation.x = 0.07 * hang; robot.rotation.y = Math.sin(now * 0.5) * 0.006; robot.rotation.z = 0; robot.position.x = robot.position.z = 0; bodyFall(); legsMove(); if (fall.limp > 0) { limpArms(now); settle(robot); }
    floor.visible = fallT >= 0; mat.uDown.value = fall.limp; floor.material.uniforms.near.value = fallT >= 0 ? Math.max(ramp(fall.drop, 1.5, DROP), fall.up ? 0.9 : 0) : 0; floor.material.uniforms.ahead.value = fall.up ? fall.up[2] : 0;
    const down = fallT >= 0 ? fall.drop * 0.85 : 0; for (const k in lights) { const l = lights[k]; if (!l || !l.position) continue; if (l.userData.y === undefined) l.userData.y = l.position.y; l.position.y = l.userData.y - down; }
    if (lights.spot) { lights.spot.target.position.y = 7 - (fallT >= 0 ? fall.drop : 0); lights.spot.target.updateMatrixWorld(); }
    const off = Math.max(ramp(t, T.cut, T.cut + 0.12) * (1 - ramp(t, T.wake + 0.35, T.wake + 0.6)), fall.dead * (fall.dead < 1 ? 0.75 + 0.25 * Math.sign(Math.sin(now * 37)) : 1)); mat.uEye.value = mix(3 + 9 * Math.exp(-since * 8), 0, off); mat.uPower.value = 1 - 0.85 * off;
    neckMove(); reactorMove(now, off, since); tear(t, o.dt); hold(robot.position.y);
    const W = Math.round(o.w * quality), H = Math.round(o.h * quality); targets(W, H);
    mat.uTime.value = now;
    R.setRenderTarget(post.main); R.render(scene, camera);
    const { bright, blur, back, last } = post, focus = camera.position.distanceTo(V1.set(0, 7.9 - (fallT >= 0 ? fall.drop : 0), 1));
    back.uniforms.a.value = post.main.texture; back.uniforms.depth.value = post.main.depthTexture; back.uniforms.focus.value = focus; pass(back, post.dof);
    blur.uniforms.a.value = post.dof.texture; blur.uniforms.d.value.set(2 / W, 0); pass(blur, post.dof2); blur.uniforms.a.value = post.dof2.texture; blur.uniforms.d.value.set(0, 2 / H); pass(blur, post.dof);
    blur.uniforms.a.value = post.dof.texture; blur.uniforms.d.value.set(3 / W, 0); pass(blur, post.dof2); blur.uniforms.a.value = post.dof2.texture; blur.uniforms.d.value.set(0, 3 / H); pass(blur, post.dof);
    last.uniforms.soft.value = post.dof.texture; last.uniforms.depth.value = post.main.depthTexture; last.uniforms.focus.value = focus; bright.uniforms.a.value = post.main.texture; pass(bright, post.t0);
    for (let i = 0; i < 3; i++) { const a = post["t" + i], b = post["s" + i]; if (i) { blur.uniforms.a.value = post["t" + (i - 1)].texture; blur.uniforms.d.value.set(0.5 / a.width, 0); pass(blur, a); }
      for (let k = 0; k < 2; k++) { blur.uniforms.a.value = a.texture; blur.uniforms.d.value.set((1 + k) / a.width, 0); pass(blur, b); blur.uniforms.a.value = b.texture; blur.uniforms.d.value.set(0, (1 + k) / a.height); pass(blur, a); } last.uniforms["b" + i].value = a.texture; }
    const f = clamp((t - T.cut + 0.12) / 0.75), u = last.uniforms; u.a.value = post.main.texture; u.time.value = now % 10; u.show.value = o.show; u.black.value = f > 0 && f < 1 ? Math.max(0, (1 - f) * (0.55 + 0.45 * Math.sin(f * 47)) * 0.85) : 0; u.warm.value = ramp(t, T.warm, T.warm + 0.5); u.corner.value = mix(1.05, 0.7, ramp(t, T.near, 5.7));
    pass(last, null); tune(o.real);
  }
  // a slower device gets a slightly smaller picture, then no cast shadow: smooth comes first
  function tune(ms) {
    if (!ms || ms > 250 || ++seen < 25) return; slow = slow * 0.93 + ms * 0.07; if (seen < 60) return;
    if (slow > 27 && quality > 0.5) { quality = Math.max(0.5, quality * 0.82); if (quality < 0.7 && R.shadowMap.enabled) { R.shadowMap.enabled = false; lights.spot.castShadow = false; scene.traverse((m) => { if (m.material) m.material.needsUpdate = true; }); } seen = 0; slow = 0; }
  }
  // where a place in the room is on the screen: 0 to 1
  const at = (x, y, z) => { V1.set(x, y, z).project(camera); return [V1.x / 2 + 0.5, 0.5 - V1.y / 2]; };

  async function start(canvas) {
    if (!window.THREE || !window.ROBOT_MODEL || !window.DecompressionStream) return false;
    cv = canvas; R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
    R.toneMapping = THREE.NoToneMapping; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.shadowMap.enabled = true; R.shadowMap.type = THREE.VSMShadowMap; R.setPixelRatio(1);
    M = await unpack(); build(); if (R.compileAsync) await R.compileAsync(scene, camera).catch(() => {}); return true;
  }
  return { start, draw, at, palms, fist, slash, mend, fallen: () => fallT, landsAt: HIT, risesAt: RISE, upAt: RISE + 4.2, floorY: FLOOR, held, view: VIEW, frame, cuts: () => TORN.filter((c) => c.k > 0 && c.k < 0.9).map((c) => ({ i: c.order, age: c.k, at: at(...c.pts.slice(c.cut * 3, c.cut * 3 + 3)) })).concat(HOLD.filter((h) => h.k > 0 && h.k < 0.9).map((h) => ({ i: h.side < 0 ? 4 : 5, age: h.k, at: at(...h.from.slice(-3)) }))), cutCount: () => cutCount + HOLD.filter((h) => h.k >= 0).length, info: () => ({ quality, shadow: R.shadowMap.enabled, ...R.info.render }) };
})();
