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
    // the armour: places, normals, places on the picture, two bones each; triangles as steps from the last corner
    const corners = (m) => { const b = u8(m * 12), q = m * 3, o = new Uint32Array(q); let v = 0; for (let i = 0; i < q; i++) { v = (v + (b[i] | (b[q + i] << 8) | (b[2 * q + i] << 16) | (b[3 * q + i] << 24))) | 0; o[i] = v; } return o; };
    const places = (p, n, lo, hi) => { const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = lo[k] + (p[k * n + i] | (p[(k + 3) * n + i] << 8)) / 65535 * (hi[k] - lo[k]); return o; };
    // (16-bit numbers of the armour are stored low byte, high byte, axis by axis)
    const p = u8(n * 6), nr = u8(n * 3), t = u8(n * 4), ia = u8(n), ib = u8(n), w = u8(n), ix = corners(h.tris), low = new Uint8Array(n * 6);
    for (let k = 0; k < 3; k++) { low.set(p.subarray(2 * k * n, (2 * k + 1) * n), k * n); low.set(p.subarray((2 * k + 1) * n, (2 * k + 2) * n), (k + 3) * n); }
    const suit = { pos: places(low, n, h.lo, h.hi), nor: new Int8Array(n * 4), uv: new Float32Array(n * 2), idx: new Uint8Array(n * 4), wgt: new Uint8Array(n * 4), ix };
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) suit.nor[i * 4 + k] = nr[k * n + i];
      for (let k = 0; k < 2; k++) suit.uv[i * 2 + k] = (t[2 * k * n + i] | (t[(2 * k + 1) * n + i] << 8)) / 65535;
      suit.idx[i * 4] = ia[i]; suit.idx[i * 4 + 1] = ib[i]; suit.wgt[i * 4] = w[i]; suit.wgt[i * 4 + 1] = 255 - w[i];
    }
    const m = h.headVerts, hp = u8(m * 6), hn = u8(m * 3), a = u8(m * 8), si = u8(m * 4), sw = u8(m * 4);
    const pos = places(hp, m, h.headLo, h.headHi), nor = new Int8Array(m * 4), a1 = new Uint8Array(m * 4), a2 = new Uint8Array(m * 4), idx = new Uint8Array(m * 4), wgt = new Uint8Array(m * 4);
    for (let i = 0; i < m; i++) {
      for (let k = 0; k < 3; k++) nor[i * 4 + k] = hn[k * m + i];
      for (let k = 0; k < 4; k++) { a1[i * 4 + k] = a[k * m + i]; a2[i * 4 + k] = a[(k + 4) * m + i]; idx[i * 4 + k] = si[k * m + i]; wgt[i * 4 + k] = sw[k * m + i]; }
    }
    const tris = corners(h.headTris); at = Math.ceil(at / 4) * 4;
    return { ...h, suit, pos, nor, a1, a2, idx, wgt, tris, move: new Float32Array(raw.slice(at)) };
  }

  /* ---------- the armour: silver plates on his bones. One arm and one leg are stored; the other side is the mirror ---------- */
  let skin;                                                       // the paint of each plate: its brightness alone makes the silver, its colours the red and gold
  async function picture() {                                      // (the small 3D library here has no loader of its own)
    // unpacked by hand, so it also opens where a page may not load pictures from inside its own code; without it he is plain silver
    let img = null; try { const b = Uint8Array.from(atob(window.ROBOT_SKIN.split(",")[1]), (c) => c.charCodeAt(0)); img = await createImageBitmap(new Blob([b], { type: "image/jpeg" }), { imageOrientation: "flipY" }); } catch (e) { /* plain silver */ }
    if (!img) { img = document.createElement("canvas"); img.width = img.height = 4; const c = img.getContext("2d"); c.fillStyle = "#b8b8b8"; c.fillRect(0, 0, 4, 4); }
    window.ROBOT_SKIN = null; const Texture = THREE.Texture || new THREE.WebGLRenderTarget(1, 1).texture.constructor; skin = new Texture(img); skin.flipY = false; skin.generateMipmaps = true; skin.minFilter = 1008; skin.anisotropy = 4; skin.needsUpdate = true;
  }
  function silver(kind = "") {                                   // kind: "helm" is his mask, "eyes" the lights in it
    const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.25, metalness: 1, side: 2 }); m.customProgramCacheKey = () => "silver" + kind;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, mat, { skin: { value: skin } });
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 at2; varying vec2 vAt; varying vec3 vRest, vRoom; varying float vHigh;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvAt = at2; vRest = position; vRoom = (modelMatrix * vec4(transformed, 1.)).xyz; vHigh = vRoom.y;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D skin; uniform vec3 uPalm; uniform vec2 uShot; uniform vec3 uHeart; uniform float uEye, uPower, uRaise, uDown, uMask, uRed, uInto; varying vec2 vAt; varying vec3 vRest, vRoom; varying float vHigh;")
        .replace("#include <color_fragment>", (kind ? "if (vRest.y > uMask) discard;\n" : "") + `vec3 paint = texture2D(skin, vAt).rgb; float look = max(paint.r, max(paint.g, paint.b)); diffuseColor.rgb = vec3(.96, .98, 1.) * (.05 + .8 * smoothstep(.0, .95, look));
        // his colours run out from the light in his chest, over every plate
        float gold = smoothstep(.45, .75, paint.g / max(look, .02)), red = smoothstep(.5, .85, (look - paint.g) / max(look, .02)), bare = smoothstep(.06, .2, look);
        float away = distance(vRoom, uHeart), reach = uRed * 19. - .6, in1 = uRed < 1. ? smoothstep(reach + .08, reach - .08, away) : 1., turned = mix(1. - in1, in1, uInto);
        vec3 worn = mix(vec3(.03, .031, .034), mix(vec3(.2, .19, .19), mix(vec3(.66, .014, .01), vec3(1., .5, .13), gold), max(red, gold * smoothstep(.0, .12, paint.g - paint.b))), bare);
        diffuseColor.rgb = mix(diffuseColor.rgb, worn, turned);`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = .34 - .1 * look;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = mix(.92, mix(.72, .9, gold), turned);")
        .replace("#include <opaque_fragment>", `{ float lum = dot(outgoingLight, vec3(.4, .4, .2)); vec3 hue = worn / max(max(worn.r, worn.g), max(worn.b, .001)); hue /= max(dot(hue, vec3(.4, .4, .2)), .25); outgoingLight = mix(outgoingLight, lum * mix(hue, vec3(1.), smoothstep(.9, 3., lum)), turned * bare * .8); }      // the blue light round him must not turn red to pink and gold to green
        float r = length(vec3(abs(vRest.x), vRest.yz) - PALM); outgoingLight += (uPalm + vec3(5., 5.5, 6.) * (vRest.x > 0. ? uShot.x : uShot.y)) * (smoothstep(.2, .13, r) * .7 + smoothstep(.035, .02, abs(r - .225)) * 1.6) * uPower;      // the lamp in each palm      // the bright edge of the change
        ${kind === "eyes" ? "{ float x = abs(vRest.x), on = smoothstep(.13, .17, x) * smoothstep(.56, .52, x); outgoingLight = mix(outgoingLight * .3, vec3(.5, 2.2, 4.2) * (.1 + uEye * .45), on); }" : ""}
        ${kind ? "outgoingLight += vec3(.15, 1.6, 3.2) * smoothstep(.12, .0, uMask - vRest.y);" : ""}      
        outgoingLight += vec3(2.6, .7, .2) * smoothstep(.2, .0, abs(away - reach)) * step(.01, uRed) * step(uRed, .99) * (uInto > .5 ? vec3(1.) : vec3(.12, 1.2, 9.));      // the glowing edge of the new colour
        outgoingLight *= max(max(smoothstep(3., 5.6, vHigh), uRaise * smoothstep(2.3, 2.7, vRest.x)), uDown);                       // below the chest he sinks into the dark
        #include <opaque_fragment>`.replace("PALM", `vec3(${M.joints.palm.map((v) => v.toFixed(4)).join(", ")})`));
    };
    return m;
  }
  function suitPart(names, mirror, skinned) {                    // the named groups of plates as one shape; mirrored for his other side
    const g = new THREE.BufferGeometry(), s = M.suit, take = [];
    for (const [name, v0, vn, t0, tn] of M.parts) { if (names.includes(name)) take.push([v0, vn, t0, tn, false, name === "skin" ? 1 : 0]); if (name === "skin" && names.includes(name)) take.push([v0, vn, t0, tn, true, 2]);      // the model's right side of the chest was left unpainted: it gets his left side, mirrored
      if (mirror && mirror.includes(name)) take.push([v0, vn, t0, tn, true]); }
    const n = take.reduce((a, t) => a + t[1], 0), q = take.reduce((a, t) => a + t[3], 0), pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), uv = new Float32Array(n * 2), idx = new Uint8Array(n * 4), wgt = new Uint8Array(n * 4), ix = new Uint32Array(q * 3);
    const other = M.bones.map((b) => (b.endsWith(".L") ? M.bones.indexOf(b.slice(0, -1) + "R") : M.bones.indexOf(b))); let v = 0, c = 0;
    for (const [v0, vn, t0, tn, flip, half] of take) {
      pos.set(s.pos.subarray(v0 * 3, (v0 + vn) * 3), v * 3); nor.set(s.nor.subarray(v0 * 4, (v0 + vn) * 4), v * 4); uv.set(s.uv.subarray(v0 * 2, (v0 + vn) * 2), v * 2); idx.set(s.idx.subarray(v0 * 4, (v0 + vn) * 4), v * 4); wgt.set(s.wgt.subarray(v0 * 4, (v0 + vn) * 4), v * 4);
      if (flip) for (let i = v; i < v + vn; i++) { pos[i * 3] *= -1; nor[i * 4] = -nor[i * 4]; idx[i * 4] = other[idx[i * 4]]; idx[i * 4 + 1] = other[idx[i * 4 + 1]]; }
      for (let i = 0; i < tn * 3; i += 3) { if (half) { const X = (k) => s.pos[(v0 + s.ix[t0 * 3 + i + k]) * 3], l = Math.min(X(0), X(1), X(2)), h = Math.max(X(0), X(1), X(2)); if (half === 1 ? h <= 0.004 : l < -0.004 || h <= 0.004) continue; } const a = s.ix[t0 * 3 + i] + v, b = s.ix[t0 * 3 + i + 1] + v, d = s.ix[t0 * 3 + i + 2] + v; ix[c++] = a; ix[c++] = flip ? d : b; ix[c++] = flip ? b : d; }
      v += vn;
    }
    const put = (k, a, size, unit) => g.setAttribute(k, new THREE.BufferAttribute(a, size, unit));
    put("position", pos, 3); put("normal", nor, 4, true); put("at2", uv, 2); if (skinned) { put("skinIndex", idx, 4); put("skinWeight", wgt, 4, true); } g.setIndex(new THREE.BufferAttribute(ix.subarray(0, c), 1)); return g;
  }
  let suitMat, suit;
  function suitBuild() {
    suitMat = silver(); suit = new THREE.SkinnedMesh(suitPart(["skin", "arm"], ["arm"], true), suitMat); suit.castShadow = suit.receiveShadow = true; suit.frustumCulled = false;
    robot.add(suit); suit.bind(robot.skeleton, new THREE.Matrix4());
  }
  /* ---------- his mask: the whole helmet closes over his head in one move, from the neck up ---------- */
  let suited = false, mask = null, masked = 0, maskTo = 0, spread = 1, redTo = 0;                          // masked: 0 open to 1 closed
  async function maskBuild() {
    if (!window.ROBOT_MASK) return; const b = Uint8Array.from(atob(window.ROBOT_MASK), (c) => c.charCodeAt(0)); window.ROBOT_MASK = null;
    const raw = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer(), len = new Uint32Array(raw, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, len))), n = h.verts, d = new Uint8Array(raw, 4 + len);
    const two = (at, i, size) => d[at + i] | (d[at + size + i] << 8), q = h.tris * 3, tri = new Uint16Array(q); let v = 0; for (let i = 0; i < q; i++) { v = (v + two(n * 13, i, q)) & 65535; tri[i] = v; }
    const plain = silver("helm"), lit = silver("eyes"), list = [];
    for (const [name, v0, vn, t0, tn] of h.groups) {
      const pos = new Float32Array(vn * 3), nor = new Int8Array(vn * 4), uv = new Float32Array(vn * 2);
      for (let i = 0; i < vn; i++) { const j = v0 + i; for (let k = 0; k < 3; k++) { pos[i * 3 + k] = h.lo[k] + two(k * 2 * n, j, n) / 65535 * (h.hi[k] - h.lo[k]); nor[i * 4 + k] = d[(6 + k) * n + j]; } for (let k = 0; k < 2; k++) uv[i * 2 + k] = two((9 + k * 2) * n, j, n) / 65535; }
      const g = new THREE.BufferGeometry(), put = (k, a, size, unit) => g.setAttribute(k, new THREE.BufferAttribute(a, size, unit)); put("position", pos, 3); put("normal", nor, 4, true); put("at2", uv, 2); g.setIndex(new THREE.BufferAttribute(tri.slice(t0 * 3, (t0 + tn) * 3), 1));
      const m = new THREE.Mesh(g, name === "eyes" ? lit : plain); m.castShadow = m.receiveShadow = true; m.frustumCulled = m.matrixAutoUpdate = m.visible = false; robot.add(m); list.push(m);
    }
    if (R.compileAsync) { for (const m of list) m.visible = true; await R.compileAsync(scene, camera).catch(() => {}); for (const m of list) m.visible = false; }
    mask = list;
  }
  function maskMove(dt) {
    if (fallT < 0) { masked = maskTo = redTo = 0; spread = 1; suited = false; }
    if (!suited && fallT > HIT + HIDE) { suited = true; redTo = 1; spread = 1; if (mask) masked = maskTo = 1; }      // unseen in the smoke he has put the suit on
    spread = clamp(spread + dt / 1.8); mat.uRed.value = spread; mat.uInto.value = redTo; mat.uHeart.value.copy(reactor.position).applyMatrix4(robot.matrixWorld);     // silver to red and gold, or back: both run out from his chest
    masked = clamp(masked + (maskTo ? dt : -dt)); mat.uMask.value = masked ? mix(6.3, 10, ease(masked)) : 0; if (!mask) return;      // how high it has closed
    const head = parts.head; for (const m of mask) { m.visible = masked > 0; m.matrix.compose(head.p, head.q, V1.set(head.s, head.s, head.s)); m.matrixWorldNeedsUpdate = true; }
  }

  // the shoulder guards and the elbow joints go halfway with the arm
  function halfway() {
    const bone = (n) => robot.pose8[M.bones.indexOf(n)], chest = parts.chest;
    for (const s of ["L", "R"]) {
      const flip = (a) => V2.set(s === "L" ? a[0] : -a[0], a[1], a[2]), upper = bone("upperarm01." + s), fore = bone("lowerarm01." + s);
      const half = (o, a, b, k, joint, on) => { o.q.copy(a.q).slerp(b.q, k); o.s = 1; o.p.copy(place(on, flip(joint))).sub(flip(joint).applyQuaternion(o.q)); };
      // the shoulder guard: it tips with the arm, a little, always to the outside, and never turns with the forearm; so it stays on the joint however the arm is held
      const out = s === "L" ? 1 : -1, S = flip(M.joints.shoulder).clone(), d0 = flip(M.joints.elbow).clone().sub(S).normalize(), back = chest.q.clone().invert(), d1 = place(upper, flip(M.joints.elbow).clone()).sub(place(upper, S.clone())).applyQuaternion(back).normalize();
      const away = (1 - d0.dot(d1)) / 2, to = d0.clone().lerp(d1, 0.2); to.x += out * (0.3) * away; const guard = bone("metacarpal2." + s), raise = Math.sqrt(clamp(away * 2));
      guard.q.copy(chest.q).multiply(T1.setFromUnitVectors(d0, to.normalize())); guard.s = 1; guard.p.copy(place(upper, S.clone())).add(V1.set(out * 0.17, 0, 0).multiplyScalar(raise).applyQuaternion(chest.q)).sub(S.applyQuaternion(guard.q));
      half(bone("metacarpal1." + s), upper, fore, 0.5, M.joints.elbow, fore);
    }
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
  let T1, T2, V1, V2, V3, ONE;
  const place = (o, v) => v.multiplyScalar(o.s).applyQuaternion(o.q).add(o.p);              // where a rest-pose point is now
  function turnAbout(list, pivot, q) { for (const o of list) { o.p.sub(pivot).applyQuaternion(q).add(pivot); o.q.premultiply(q); } }
  function settle(mesh) { halfway(); mesh.pose8.forEach((o, i) => { mesh.skeleton.bones[i].matrix.compose(o.p, o.q, V1.set(o.s, o.s, o.s)); }); }

  /* ---------- what it is made of ---------- */
  function material(uniforms) {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.09 });
    m.customProgramCacheKey = () => "own";
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uMouth; varying vec2 vJaw; attribute vec4 a1; attribute vec4 a2; varying vec4 v1; varying vec4 v2; varying vec3 vRest, vRoom; varying float vHigh;")
        // speaking: everything under the line between the lips goes down with the jaw, less and less toward the cheeks
        .replace("#include <begin_vertex>", `#include <begin_vertex>
        vJaw = vec2(0.);
        if (uMouth > 0. && position.y > 6.9 && position.y < 7.8 && position.z > .5) {
          float wide = .33 + max(0., 7.5085 - position.y) * 1.1, w = (1. - smoothstep(wide * .25, wide, abs(position.x))) * smoothstep(.6, 1.15, position.z);
          vJaw = vec2(position.y < 7.4975 || (position.y < 7.515 && normal.y > 0.) ? 1. : 0., w);
          transformed.y -= .15 * uMouth * w * vJaw.x; transformed.z -= .05 * uMouth * w * vJaw.x;
        }`)
        .replace("#include <project_vertex>", "#include <project_vertex>\nv1 = a1; v2 = a2; vRest = position; vRoom = (modelMatrix * vec4(transformed, 1.)).xyz; vHigh = vRoom.y;");
      // what was stretched between the lips is left out, so the mouth is open there
      s.fragmentShader = s.fragmentShader.replace("void main() {", "void main() {\nif (vRest.y < uMask) discard;      // the mask has closed up to here\nif (uMouth > 0. && vJaw.y > .06 && vJaw.x > .02 && vJaw.x < .98) discard;").replace("#include <common>", `#include <common>
        varying vec4 v1; varying vec4 v2; varying vec3 vRest, vRoom; varying float vHigh; varying vec2 vJaw; uniform float uMouth, uMask;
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
  function geometry(M, index) {
    const g = new THREE.BufferGeometry(), at = (k, a, s, n) => g.setAttribute(k, new THREE.BufferAttribute(a, s, n));
    at("position", M.pos, 3); at("normal", M.nor, 4, true); at("a1", M.a1, 4, true); at("a2", M.a2, 4, true); at("skinIndex", M.idx, 4); at("skinWeight", M.wgt, 4, true);
    g.setIndex(new THREE.BufferAttribute(index, 1)); return g;
  }

  let said = 0;
  // where the light in his chest is on the screen, once he stands; and the press on it
  function heart() { if (fallT < STANDS || !suit) return null; const c = V3.copy(reactor.position).applyMatrix4(robot.matrixWorld), a = at(c.x, c.y, c.z), b = at(c.x, c.y + 0.5, c.z); return { x: a[0], y: a[1], r: Math.abs(b[1] - a[1]) }; }
  // each press: the mask comes onto his face, or goes
  function change() { if (!heart() || !mask) return null; maskTo = 1 - maskTo; return maskTo ? "mask" : "face"; }
  function paint() { if (!heart() || spread < 1) return null; redTo = 1 - redTo; spread = 0; return redTo ? "red" : "silver"; }      // his chest: the colour of the whole armour
  function face() { if (!heart()) return null; const h = parts.head, c = place(h, V3.set(0, 7.35, 0.3)).applyMatrix4(robot.matrixWorld), a = at(c.x, c.y, c.z), b = at(c.x, c.y + 1, c.z); return { x: a[0], y: a[1], r: Math.abs(b[1] - a[1]) }; }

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
          const j = clamp(i, 2, n - 3); scene.remove(h.m); h.k = 0.001; h.from = pts.slice(0, j * 3 + 3); h.up = tube(h.from, 0.16); scene.add(h.up); parted = true; break;
        }
        prev = q;
      }
    }
    return parted;
  }
  function mend() {
    for (const c of TORN) if (c.hand >= 0) { c.hand = -1; c.k = -1; split(c, c.usual); }
    for (const h of HOLD) if (h.k >= 0) { scene.remove(h.up); h.up.geometry.dispose(); h.k = -1; h.y = 99; scene.add(h.m); }
    zoomTo = zoomed = 1; back.position.set(0, 6.6, -9); shaft.visible = false; fallT = -1; if (floor) floor.visible = false; if (smoke) for (const m of smoke.all) m.visible = false; if (legs) legs.group.visible = false;
  }

  /* ---------- the fall: with both thick wires gone his weight takes him down; he hits, bounces, and slumps ---------- */
  const BASE = 0.975, DEEP = 28, FLOOR = -9.3 - DEEP, LOW = 3.8, DROP = BASE - (FLOOR + LOW), GRAV = 16, HIT = 3.65, HOLDS = 6.7, HIDE = 4.9, WALK = 6.2, RISE = HIT + WALK, STANDS = HIT + 3.7 + HOLDS;      // BASE: his hips; LOW: how high they are above the floor as he lands; DEEP: how much farther than one body length he falls; HIDE: when the smoke has covered him; WALK: when he sets out
  // the way down: he drops, the lights in his hands and feet come on and hold him to a steady fall, he turns over once as he comes down, and hits hard
  const turnOver = new THREE.Quaternion(), TURN = [1.1, 3.0];     // when the turn starts and ends
  const WAY = [[0, 0, 0], [0.45, 1.62, 7.2], [1.15, 8.0, 9.6], [2.95, 22.5, 9], [HIT, DROP, 31]];      // time, how far down, how fast: always downward
  function dropAt(s) {
    let i = 0; while (i < WAY.length - 2 && WAY[i + 1][0] <= s) i++; const [t0, a, va0] = WAY[i], [t1, b, vb] = WAY[i + 1], h = t1 - t0, k = clamp((s - t0) / h), k2 = k * k, k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * a + (k3 - 2 * k2 + k) * h * va0 + (3 * k2 - 2 * k3) * b + (k3 - k2) * h * vb;
  }
  let fallT = -1, floor = null, sag = 0, lean = 0, fall = { drop: 0, slump: 0, lag: 0, limp: 0, side: 1, dead: 0, tuck: 0, jets: 0 };
  const dropped = () => (fallT >= 0 ? fall.drop : 0);
  const recoil = () => (fallT > 0 ? 16 * Math.min(1, fallT / 0.5) ** 2 : 0);
  /* ---------- both palms to the floor: he lifts off as on a first try: a hop, a drop, then high up;
     up there the jets begin to choke, one at a time; each one jolts him and he catches himself.
     he comes down shaking and swaying, comes down on both feet, they slip away under him, he nearly falls, catches himself and stands ---------- */
  // the jets are steady on the way up; coming down they choke four times in all. The first three: from, to, which one (0 and 1 his hands, 2 and 3 his feet; left, right)
  const FAULTS = [[0.1, 0.42, 3], [0.85, 1.15, 2], [1.55, 1.8, 0]];
  // the fourth: just above the floor both feet miss and stay out, so he comes down too hard and they slip from under him
  const STAND = 2.5;                                               // how long he slips and gets his balance back
  const TOP = 9;                                                   // how high he gets
  const sky = { t: -1, h: 0, v: 0, dip: 0, dv: 0, power: 0, sway: 0, roll: 0, x: 0, down: -1, asked: -9, falls: 0, on: 0, rv: 0, xv: 0, late: 0, j: [1, 1, 1, 1], dead: [false, false, false, false], jolt: [0, 0], pops: 0, cuts: 0, bad: 0, stand: -1, slip: 0, wide: 0 };
  // Lucy was called: he bends his knees, shoots straight up and is gone. Gives the time that takes, in ms, or 0 if he does not stand
  function leave() {
    if (!heart() || sky.leave) return 0; if (beam.on) stream(false); carried.held = false; lift("left", false); lift("right", false); const air = sky.t >= 0 && sky.h > 0.3;
    Object.assign(sky, { leave: true, seen: sky.h, t: air ? 0.75 : 0.15, v: air ? Math.max(0, sky.v) : 0, down: -1, stand: -1, slip: 0 }); return air ? 1500 : 2100;
  }
  function hover(ask) {                                             // ask: how long he should stay up if nobody holds him there
    if (sky.t >= 0) { if (!ask && sky.down < 0) sky.held = sky.t; return true; }
    if (!heart() || sky.dip || carried.held || carried.h || arms.some((a) => a.loaded || (a.shot >= 0 && a.shot < LOWER))) return false;
    lift("left", false); lift("right", false); dips = dips || 1; Object.assign(sky, { t: 0, h: 0, v: 0, down: -1, stand: -1, held: ask || 0 }); return true;
  }
  /* ---------- picked up between two fingers: he is lifted off the floor, carried to any place on the screen, made larger or smaller, and set down again.
     x, y: how far from the middle, in parts of the screen; k: his size. The floor and the light behind him go with him ---------- */
  const spot0 = { x: 0, y: 0, k: 1, tx: 0, ty: 0, tk: 1, held: false, h: 0, v: 0, on: 0, t: 0, speed: 0, swing: 0, sv: 0, unit: 0.05, chest: -0.29 }, carried = { ...spot0 };
  function grab(on, up = true) {                                    // up: off the floor, or only to change his size
    if (!on) { carried.held = false; return true; }
    if (!heart() || sky.t >= 0 || beam.on || arms.some((a) => a.loaded || (a.shot >= 0 && a.shot < LOWER))) return false;
    if (up && !carried.held) { lift("left", false); lift("right", false); dips = dips || 1; carried.t = 0; } carried.held = up; return true;
  }
  function carry(x, y, k) {                                         // his chest always stays on the screen
    const h = heart(); if (!h) return; const u = carried.unit = 2 * h.r / carried.k, hx = (h.x - 0.5 - carried.x) / carried.k; if (carried.h < 0.05) carried.chest = (h.y - 0.5 - carried.y) / carried.k; const hy = carried.chest; carried.tk = clamp(k, 0.3, 2.2);      // unit: one unit of the room, in heights of the screen
    carried.tx = clamp(x, -0.42 - hx * carried.tk, 0.42 - hx * carried.tk); carried.ty = clamp(y, Math.min(0.02 + 3.5 * u * carried.tk, 0.45) - 0.5 - hy * carried.tk, 0.36 - hy * carried.tk);
  }
  function putStep(dt) {
    if (fallT < STANDS) { Object.assign(carried, spot0); return; }
    const go = 1 - Math.exp(-dt * 13), wasX = carried.x, wasY = carried.y; carried.x += (carried.tx - carried.x) * go; carried.y += (carried.ty - carried.y) * go; carried.k += (carried.tk - carried.k) * go; carried.t += dt;
    const vx = dt ? (carried.x - wasX) / dt : 0, vy = dt ? (carried.y - wasY) / dt : 0; carried.speed += (Math.hypot(vx, vy) - carried.speed) * (1 - Math.exp(-dt * 6));
    if (carried.held) { carried.v += ((2.3 + 0.12 * Math.sin(carried.t * 3) - carried.h) * 90 - carried.v * 13) * dt; carried.h = Math.max(0, carried.h + carried.v * dt); }
    else if (carried.h > 0) { carried.v -= 34 * dt; carried.h += carried.v * dt; if (carried.h <= 0) { sky.dv = 3 + 0.75 * Math.abs(carried.v); carried.h = carried.v = 0; sky.falls++; } }      // let go: he drops, and his knees take it
    carried.on = clamp(carried.h / 0.9);
    // he hangs from your fingers: his body swings behind the movement and back
    carried.sv += ((carried.on * clamp(-vx * 0.55, -0.6, 0.6) - carried.swing) * 55 - carried.sv * 6.5) * dt; carried.swing += carried.sv * dt; if (!carried.on && Math.abs(carried.swing) + Math.abs(carried.sv) < 0.003) carried.swing = carried.sv = 0;
  }
  // in the air his arms go round for balance, wilder the faster he is carried
  function dangle(q) {
    const o = { turn: 0, lean: 0, bow: 0, yaw: 0, nod: 0, tilt: 0, x: 0, ...q, legs: false }, t = carried.t, wild = clamp(0.35 + carried.speed * 1.6 + 0.5 * (1 - ramp(t, 0.2, 1.1))); const eyes = near0(o.yaw - o.turn); o.turn = 0.14 * Math.sin(t * 1.9); o.yaw = o.turn + eyes; o.lean *= 0.3; o.bow = 0.1 + 0.05 * Math.sin(t * 2.6); o.nod += 0.12; o.x *= 0.3;
    for (const [n, s] of [["L", 1], ["R", -1]]) { const a = t * (5 + 3 * wild) + s * 1.2, c = Math.cos(a), i = Math.sin(a); o[n] = { up: [s * 0.85, -0.25 + 0.55 * wild * i, 0.12 + 0.4 * wild * c], fore: [s * 0.72, 0.1 + 0.6 * wild * i, 0.35 + 0.45 * wild * c], dir: [s * 0.75, 0.25 + 0.4 * wild * i, 0.4], face: [0, -0.5, 0.86], curl: [[2, 6, 6], [6, 12, 8], [5, 10, 8], [7, 13, 8], [9, 15, 10]] }; }
    return o;
  }
  // the whole picture of him is moved and scaled as the last step of the camera, so nothing about him changes shape
  function putView() {
    const up = carried.h * carried.unit * carried.k, over = up ? clamp(0.02 - (0.5 + carried.y + (carried.chest - 3.5 * carried.unit) * carried.k - up), 0, up) : 0, down = carried.y + over;      // lifted at the top of the screen, the floor goes down instead of his head going out
    if (!carried.x && !down && carried.k === 1) return; const e = camera.projectionMatrix.elements;
    for (let c = 0; c < 4; c++) { const w = e[c * 4 + 3]; e[c * 4] = e[c * 4] * carried.k + 2 * carried.x * w; e[c * 4 + 1] = e[c * 4 + 1] * carried.k - 2 * down * w; } camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  const aimOf = (i) => (beam.on || beam.k > 0 ? [clamp((beam.aim[i][0] - carried.x) / carried.k, -0.6, 0.6), clamp((beam.aim[i][1] - carried.y) / carried.k, -0.62, 0.55)] : beam.aim[i]);      // where the light goes, seen from where he stands
  function skyStep(dt) {
    if (fallT < STANDS) { Object.assign(sky, { leave: false, t: -1, h: 0, v: 0, dip: 0, dv: 0, power: 0, roll: 0, rv: 0, x: 0, xv: 0, late: 0, on: 0, bad: 0, stand: -1, slip: 0, wide: 0, j: [1, 1, 1, 1], dead: [false, false, false, false] }); return; }
    const flying = sky.t >= 0; let want = 0, push = 0;
    if (flying) {
      const t = (sky.t += dt), up = t - 0.75; if (sky.stand >= 0) { sky.stand += dt; if (sky.stand > STAND) { sky.t = -1; sky.stand = -1; } }
      else if (!sky.leave && sky.down < 0 && ((up > 5.4 && t - sky.held > 0.7) || up > 9.4)) sky.down = t;
      const land = sky.down < 0 ? -1 : t - sky.down, cut = land < 0 || sky.stand >= 0 || sky.t < 0 ? null : FAULTS.find((c) => land >= c[0] && land < c[1]), out = cut ? cut[2] : -1, foot = out > 1, miss = land > 0.8 && sky.stand < 0 && sky.t >= 0 && sky.h < 1.3, ends = sky.stand >= 0 || sky.t < 0;
      if (ends) push = 0;
      else if (up < 0) push = 0.25 + 0.25 * ramp(t, 0.1, 0.7) + 0.2 * Math.sin(t * 47) * (t < 0.5 ? 1 : 0);      // the jets cough and catch
      else {
        if (sky.leave) { sky.v += (6 + 34 * ramp(up, 0, 0.6)) * dt; push = 1.15; }
        else if (land < 0) {
          want = 2.4 * ramp(up, 0, 0.6) - 0.7 * Math.exp(-(((up - 1.35) / 0.42) ** 2)) + (TOP - 2.4) * ramp(up, 1.6, 4.1) + 0.35 * Math.sin(up * 1.9); sky.v += ((want - sky.h) * 16 - sky.v * 5) * dt; push = clamp(0.72 + sky.v * 0.12 + 0.08 * Math.sin(t * 31) * Math.sin(t * 7));
        } else { const to = -2.3 + 0.5 * ramp(3.4 - sky.h, 0, 2); sky.v += (miss ? -5 : cut ? (foot ? -6 : -3) : clamp((to - sky.v) * 3.5, -5, 7)) * dt; sky.v = Math.max(sky.v, -4.8); push = 0.85; }
        sky.h += sky.v * dt; if (sky.h <= 0) { sky.h = 0; if (up > 0.5) { sky.dv = 4 + 1.3 * Math.abs(sky.v); sky.v = 0; sky.stand = 0; sky.falls++; } }      // down: his knees take it
      }
      // each jet by itself: gone at once, back with a stutter and a flare
      sky.j.forEach((had, i) => { const hand = i < 2, over = hand && (ends || (land > 0.8 && sky.h < 3.4)), gone = i === out || (!hand && (miss || ends));
        if (over) { sky.j[i] = had * Math.exp(-dt * 7); sky.dead[i] = false; return; }      // his hands go out quietly before the floor
        const cough = !hand && land > 0.8 && sky.h < 3.4 && !gone;      // lower down both feet cough before they go out
        const to = cough ? (Math.sin(t * 37 + i * 2.4) + 0.6 * Math.sin(t * 61 + i) > -0.1 ? 1 : 0.12) : gone ? 0.04 * (Math.sin(t * 90 + i) > 0.6 ? 6 : 1) : sky.dead[i] ? 1.25 : 1 - (land >= 0 ? 0.09 * (1 + Math.sin(t * 53 + i * 2.1)) : 0); if (gone && !sky.dead[i]) sky.cuts++; else if (!gone && sky.dead[i]) sky.pops++; sky.dead[i] = gone; sky.j[i] = had + (to - had) * (1 - Math.exp(-dt * (gone ? 38 : 22))); });
      sky.bad = out < 0 ? 0 : (out % 2 ? -1 : 1) * (foot ? 1 : 0.6);      // the side that dips
    } else { sky.j.fill(1); sky.dead.fill(false); sky.bad = 0; }
    sky.jolt = sky.jolt.map((v, i) => v + ((sky.t > 0.75 && sky.stand < 0 && sky.dead[i + 2] ? (sky.h < 1.4 ? 0.35 : 1) : 0) - v) * (1 - Math.exp(-dt * 7)));
    sky.power += (push - sky.power) * (1 - Math.exp(-dt * (flying ? 14 : 7))); const air = clamp(sky.h / 0.8);
    const crouch = flying && sky.stand >= 0 ? 3.3 * sky.slip + 0.5 * Math.exp(-(((sky.stand - 1.6) / 0.3) ** 2)) : flying && sky.t < 0.75 ? 0.55 * Math.sin(Math.min(1, sky.t / 0.75) * Math.PI) : 0; sky.dv += (-(sky.dip - crouch) * 60 - sky.dv * 11) * dt; sky.dip += sky.dv * dt; if (!flying && Math.abs(sky.dip) + Math.abs(sky.dv) < 0.01) sky.dip = sky.dv = 0;
    const t = Math.max(0, sky.t), calm = 1 / (1 + 0.1 * t), st = flying && sky.stand >= 0 ? sky.stand : -1, sway = air * calm * (0.07 * Math.sin(t * 2.5) + 0.03 * Math.sin(t * 4.3 + 1));
    // both feet slide away to the front and to one side, he drops back with his arms going round, then pulls himself up over them
    const was = sky.slip, went = st < 0 ? 0 : ramp(st, 0, 0.6), side = fall.side; sky.slip = went * (1 - ramp(st, 0.95, 1.6)); if (was < 0.02 && sky.slip >= 0.02) sky.scuffs = (sky.scuffs || 0) + 1;
    const over = st < 0 ? 0 : Math.exp(-(((st - 1.55) / 0.3) ** 2)), wobble = st < 0 ? 0 : 0.05 * Math.sin(st * 11) * ramp(st, 0.5, 0.8) * (1 - ramp(st, 1.6, 2.4));
    // a dead jet lets that side dip, a short jolt, and he pulls himself upright again
    const down = flying && sky.down >= 0 && st < 0 ? ramp(t - sky.down, 0, 0.8) * clamp(sky.h / 1.6) : 0, d = Math.max(0, t - sky.down), rock = Math.sin(d * 4.2);      // coming down he shakes, and rocks from side to side
    const lean = sway * (1 - down) + down * (0.17 * rock + 0.05 * Math.sin(d * 13) + 0.03 * Math.sin(d * 23)) - air * 0.14 * sky.bad + wobble + 0.24 * side * sky.slip - 0.08 * side * over;
    sky.rv += ((lean - sky.roll) * 60 - sky.rv * 9) * dt; sky.roll += sky.rv * dt; sky.late += (sky.roll - sky.late) * (1 - Math.exp(-dt * 5)); sky.wide += ((sky.bad ? 1 : 0) - sky.wide) * (1 - Math.exp(-dt * 8));
    const drift = air * calm * -0.45 * Math.sin(t * 2.5 - 0.7) * (1 - down) - down * 1.5 * Math.sin(d * 4.2 - 0.5) + air * 0.25 * sky.bad - 0.5 * side * sky.slip; sky.xv += ((drift - sky.x) * 14 - sky.xv * 7) * dt; sky.x += sky.xv * dt; sky.on = air; if (!flying && Math.abs(sky.roll) + Math.abs(sky.rv) + Math.abs(sky.x) < 0.002) sky.roll = sky.rv = sky.x = sky.xv = sky.slip = sky.wide = 0;
    sky.bow = air * (0.07 + 0.08 * Math.sin(t * 1.7 + 0.5) * calm) + down * (0.09 * Math.sin(d * 3.1) + 0.025 * Math.sin(d * 19)) - 0.48 * sky.slip + 0.3 * over;
  }
  // his arms while he flies: down and out, palms to the floor, each one correcting the sway
  function flying(q) {
    const o = { turn: 0, lean: 0, bow: 0, yaw: 0, nod: 0, tilt: 0, x: 0, ...q, legs: false }, t = sky.t, round = (v) => v3(v).applyQuaternion(mine).toArray(); o.lean *= 0.4; o.bow *= 0.4;
    const st = sky.stand, reel = st < 0 ? 0 : ramp(st, 0.15, 0.45) * (1 - ramp(st, 1.35, 2.1));
    for (const [n, s] of [["L", 1], ["R", -1]]) { const lost = 0.16 * clamp(1 - sky.j[n === "L" ? 0 : 1]), w = s * sky.roll * 0.9 + 0.04 * Math.sin(t * 8.7 + s) + 0.2 * sky.wide + lost; o[n] = { up: [s * (0.42 + w), -0.9, -0.05], fore: [s * (0.4 + w * 1.3), -0.88, 0.22 + lost], dir: [s * 0.62, -0.12 + w * 0.5, 0.72], face: [s * w, -1, -0.1], curl: [[2, 6, 6], [4, 8, 6], [3, 7, 5], [4, 8, 6], [6, 10, 8]] };
      if (reel) { const a = st * 8.5 + s * 1.1, c = Math.cos(a), i = Math.sin(a), to = (v, w) => v.map((x, j) => mix(x, w[j], reel)); o[n].up = to(o[n].up, [s * 0.85, 0.12 + 0.5 * i, 0.15 + 0.45 * c]); o[n].fore = to(o[n].fore, [s * 0.7, 0.3 + 0.6 * i, 0.3 + 0.5 * c]); o[n].dir = to(o[n].dir, [s * 0.75, 0.4 + 0.4 * i, 0.4]); o[n].face = to(o[n].face, [0, -0.45, 0.9]); } for (const d of ["up", "fore", "dir", "face"]) o[n][d] = round(o[n][d]); }
    return o;
  }
  function fallStep(now, dt) {
    skyStep(dt); putStep(dt); meStep(dt); lifeStep(now);
    let cutSide = 0, gone = 0;
    for (const h of HOLD) {
      if (h.k < 0) continue; h.k += dt; gone++; cutSide += h.side;
      const top = h.from, k = h.k, a = -0.45 * h.side * (Math.exp(-k * 1.2) * Math.sin(k * 5.5) + 0.3 * (1 - Math.exp(-k * 2))), o = [];
      for (let i = 0; i < top.length; i += 3) { const dx = top[i] - top[0], dy = top[i + 1] - top[1], q = a * clamp(Math.hypot(dx, dy) / 3), cs = Math.cos(q), sn = Math.sin(q); o.push(top[0] + dx * cs - dy * sn, top[1] + dx * sn + dy * cs, top[i + 2]); }
      const spring = recoil(); if (spring) for (let i = 1; i < o.length; i += 3) o[i] += spring;
      bend(h.up, o);                                               // (nothing is left hanging from his back)
    }
    const one = gone === 1 ? HOLD.find((h) => h.k >= 0) : null;
    sag += ((one ? 1 : 0) - sag) * Math.min(1, dt * 7); lean += ((one ? cutSide : 0) - lean) * Math.min(1, dt * 7);
    if (gone < 2) { fall = { drop: 0, slump: 0, lag: 0, limp: 0, side: 1, dead: 0, tuck: 0, jets: 0, u: -1 }; return; }
    if (fallT < 0) { fallT = 0; fall.side = lean < 0 ? -1 : 1; for (const c of TORN) if (c.hand < 0 && !(c.k > 0)) c.hand = 0; }     // the thin ones cannot take his weight
    fallT += dt * (fallT > HIT && fallT < HIT + 0.04 ? 0.4 : 1);      // the blow stops time for a moment
    const u = fallT - HIT, k = fall.key = getUp(Math.max(0, u)), into = fall.into = 0.55 * ramp(fallT, 2.75, 3.35) + 0.45 * clamp((fallT - 3.46) / (HIT - 3.46)) ** 1.4, jar = u > 0 ? Math.exp(-u * 6) * Math.sin(u * 15) : 0;
    fall.u = u; fall.drop = u < 0 ? dropAt(fallT) : BASE - (FLOOR + k[1] - 0.5 * jar); fall.above = u < 0 ? DROP - fall.drop : 0;      // the knees and the arm take the blow
    if (me.legs > 0.002) { const long = (m) => -(m.thigh.y * THIGH + m.shin.y * SHIN), high = clamp(Math.max(long(me.L), long(me.R)) + M.legs.ankle - (M.legs.hip[1] - BASE), 3.4, 8.9); fall.drop = mix(fall.drop, BASE - (FLOOR + high), me.legs); }      // your knees bend: his hips go down with them
    fall.slump = 0; fall.lag = 0; fall.limp = ramp(fallT, 0, 0.55);
    const over = clamp((fallT - TURN[0]) / (TURN[1] - TURN[0])), spin = over - 0.13 * Math.sin(over * Math.PI * 2), wind = Math.sin(clamp((fallT - 0.6) / 0.6) * Math.PI), turned = (over < 1 ? -Math.PI * 2 * spin : 0) + 0.2 * wind;
    fall.tuck = Math.min(1, 1.25 * Math.sin(over * Math.PI) ** 1.6); turnOver.setFromAxisAngle(V1.set(1, 0, 0), turned);
    if (sky.on > 0.002) turnOver.premultiply(T1.setFromAxisAngle(V1.set(0, 0, 1), sky.late * 0.85 * sky.on)); fall.fire = ramp(fallT, 1.08, 1.16) * (1 - ramp(fallT, 1.4, 1.65)); fall.jets = Math.max(sky.power > 0.02 ? sky.power : 0, fall.fire); fall.spread = Math.max(sky.power > 0.02 ? sky.power : 0, ramp(fallT, 0.35, 0.6) * (1 - ramp(fallT, 2.8, 3.1)));      // spread: his arms are out while he falls
    fall.hop = 1.3 * Math.sin(clamp((fallT - 1.12) / 0.65) * Math.PI);      // the jerk it gives him
    fall.pitch = turned + k[3] * into + 0.1 * jar; fall.bow = k[5] * into + 14 * jar; fall.roll = k[20] * into; fall.twist = k[21] * into - 0.2 * (fall.aim || 0) * fall.side; fall.ahead = k[2] * into;
    fall.walk = k.walk || null; fall.sway = 0; fall.tread = 0; fall.steps = 0; if (k.walk) { const g = k.walk; fall.sway = g.sway; fall.twist = -0.09 * g.wide * fall.side; fall.steps = g.steps; fall.tread = g.steps && u < ARRIVES + 1 ? Math.exp(-(g.steps < STEPS ? g.since : u - ARRIVES) * 11) : 0; }
    const v = u - HOLDS; fall.rise = ramp(v, 2.0, 3.5); fall.lift = ramp(v, 1.6, 3.0); fall.last = ramp(v, 8.4, 10.3); fall.aim = 0;      // his hands stay down until a gesture or a click asks for them
    fall.round = ramp(v, 4.5, 5.9);
         // last: the closing picture, head down and one hand raised in blue light
    fall.dead = u < 0 ? 0 : ramp(u, 0, 0.15) * (1 - ramp(u, 0.8, 1.2)) * 0.8;
  }
  /* ---------- the landing: down on one knee with a fist in the floor and the other arm thrown back, still for a moment,
     the head comes up, then he pushes up off the front leg and the back foot steps in ---------- */
  const UP = [
    // time, hips: height, forward | lean, -, head | front foot x y z | the knee on the floor: x, its ankle: height, x | its toes down | front hand: on the knee, hanging | back hand hanging | fist on the floor: x, z | knees outward: front, back | roll, twist
    [0.00, 3.80, 0.0, 1.18, 0, -6, 2.45, 0.8, 4.3, 2.3, 1.2, 1.75, 1.0, 0, 0, 0, 1.55, 4.75, 0.42, 0.16, 0.06, 0.55],
    [0.90, 3.80, 0.0, 1.18, 0, -8, 2.45, 0.8, 4.3, 2.3, 1.2, 1.75, 1.0, 0, 0, 0, 1.55, 4.75, 0.42, 0.16, 0.06, 0.55],
    [2.00, 3.80, 0.0, 1.18, 0, -60, 2.45, 0.8, 4.3, 2.3, 1.2, 1.75, 1.0, 0, 0, 0, 1.55, 4.75, 0.42, 0.16, 0.06, 0.55],
    [3.50, 3.80, 0.0, 1.18, 0, -60, 2.45, 0.8, 4.3, 2.3, 1.2, 1.75, 1.0, 0, 0, 0, 1.55, 4.75, 0.42, 0.16, 0.06, 0.55]
    ];
  const UPRIGHT = [0, 8.50, 4.35, 0, 0, 0, 1.60, 0.8, 4.6, 1.55, 0.8, 4.5, 0, 0, 1, 1, 3.0, 4.3, 0.16, 0.16, 0, 0];      // how he stands at the end
  // hidden by the smoke he has got up and gone back; then he walks out of it: four steps forward and one that brings his feet together
  const PACE = 0.8, STEPS = 5, FROM = -14, STEP = (UPRIGHT[2] - FROM) / (STEPS - 1), ARRIVES = WALK + PACE * STEPS;
  function walkAt(s) {
    const p = clamp((s - WALK) / PACE, 0, STEPS), i = Math.min(STEPS - 1, Math.floor(p)), a = p - i, w = clamp((a - 0.1) / 0.9), far = STEPS - 1, o = [null, null];
    const at = p < 1 ? 0.5 * p * p : p > far ? far - 0.5 * (STEPS - p) ** 2 : p - 0.5, go = ramp(p, 0, 0.8) * (1 - ramp(p, STEPS - 1, STEPS));
    for (const j of [0, 1]) {
      if (i % 2 === j) { const from = i < 2 ? 0 : i - 1, to = Math.min(far, i + 1), push = i ? 0.45 * (1 - ramp(w, 0.3, 0.7)) : 0; o[j] = { z: mix(from, to, ease(w)), tip: push - 0.32 * Math.sin(clamp((w - 0.5) / 0.5) * Math.PI), y: 0.85 * Math.sin(w * Math.PI) + 0.6 * push }; }      // this one swings forward
      else { const heel = i > 0 && i < far || i === 0 ? 0.45 * ramp(a, 0.62, 1) * (i < far ? 1 : 0) : 0; o[j] = { z: i ? Math.min(far, i) : 0, tip: heel, y: 0.6 * heel }; }                                              // this one carries him, and its heel comes up as he passes
    }
    const wide = o[0].z - o[1].z, k = UPRIGHT.slice(); k[1] -= 0.36 * wide * wide; k[2] = FROM + at * STEP; k[3] = 0.06 * go; k[5] = -3 * go; k.walk = { L: o[0], R: o[1], wide, go, sway: (i % 2 ? 1 : -1) * 0.38 * Math.sin(a * Math.PI) * go, near: ramp(p, 3.2, STEPS), steps: Math.floor(p + 1e-6), since: a * PACE }; return k;
  }
  function getUp(s) { if (s >= HIDE) return walkAt(s);                                             // a smooth line through the poses, without a stop at each one
    const n = UP.length; if (s >= UP[n - 1][0]) return UP[n - 1];
    let i = 0; while (i < n - 2 && UP[i + 1][0] <= s) i++;
    const a = UP[i], b = UP[i + 1], h = b[0] - a[0], k = (s - a[0]) / h, k2 = k * k, k3 = k2 * k;
    const slope = (j, c) => { if (j <= 0 || j >= n - 1) return 0; const l = (UP[j][c] - UP[j - 1][c]) / (UP[j][0] - UP[j - 1][0]), r = (UP[j + 1][c] - UP[j][c]) / (UP[j + 1][0] - UP[j][0]); return l * r <= 0 ? 0 : 2 * l * r / (l + r); };
    return a.map((v, c) => (2 * k3 - 3 * k2 + 1) * v + (k3 - 2 * k2 + k) * h * slope(i, c) + (3 * k2 - 2 * k3) * b[c] + (k3 - k2) * h * slope(i + 1, c));
  }
  function bodyFall() {
    const q = new THREE.Quaternion().setFromAxisAngle(v3([1, 0, 0]), (fall.pitch || 0) + 0.05 * sag).multiply(T1.setFromAxisAngle(V1.set(0, 0, 1), (fall.roll || 0) * fall.side - 0.11 * lean)).multiply(T1.setFromAxisAngle(V1.set(0, 1, 0), (fall.twist || 0) * fall.side));
    const pivot = v3([0, BASE, 0]), move = pivot.clone().sub(pivot.clone().applyQuaternion(q));
    robot.quaternion.premultiply(q); robot.position.add(move); robot.position.y -= fall.drop - (fall.hop || 0) + 0.25 * sag; robot.position.x += 0.2 * lean + (fall.sway || 0); robot.position.z += fall.ahead || 0;
    if (life.on || me.on) {                                      // about his hips: how you lean and turn, or his own small movements
      q.setFromAxisAngle(V1.set(0, 1, 0), me.turn + life.side * 0.03).multiply(T1.setFromAxisAngle(V1.set(0, 0, 1), me.lean + life.side * 0.018 + sky.roll + carried.swing)).multiply(T1.setFromAxisAngle(V1.set(1, 0, 0), me.bow + life.breath * 0.012 + (sky.bow || 0)));
      pivot.applyQuaternion(robot.quaternion).add(robot.position); robot.quaternion.premultiply(q); robot.position.sub(pivot).applyQuaternion(q).add(pivot); robot.position.x += me.x + life.side * 0.22 + sky.x; robot.position.y += sky.h + carried.h - sky.dip - Math.abs(life.side) * 0.03;
    }
    robot.updateMatrixWorld(true);
  }
  /* ---------- his legs: hips, thighs, shins and feet, seen when he comes down ---------- */
  let legs = null;
  let THIGH = 3.8, SHIN = 4.1;
  function legsBuild() {
    THIGH = M.legs.thigh; SHIN = M.legs.shin; const group = new THREE.Group(), piece = {};
    for (const n of ["thigh", "shin", "knee", "foot", "toe"]) piece[n] = [suitPart([n]), suitPart([], [n])];
    const side = (s) => { const g = { s }; for (const n in piece) { const o = g[n] = new THREE.Mesh(piece[n][s > 0 ? 0 : 1], suitMat); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; group.add(o); } return g; };
    group.visible = false; scene.add(group); legs = { group, L: side(1), R: side(-1) };
  }
  function legsMove() {
    legs.group.visible = fallT >= 0; if (fallT < 0) return; way.copy(mine).multiply(turnOver);
    const facing = (y, front) => { const z = front.clone().addScaledVector(y, -front.dot(y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)); };
    const k = fall.key, air = 1 - (fall.into || 0);
    for (const g of [legs.L, legs.R]) {
      const s = g.s, hip = robot.localToWorld(v3([s * M.legs.hip[0], M.legs.hip[1], M.legs.hip[2]])), front = s === fall.side, c = front ? 6 : 9, toes = front ? 0 : k[12];
      const foot = v3([s * k[c], FLOOR + (fall.above || 0) + Math.max(M.legs.ankle, k[c + 1]), k[c + 2]]), tread = fall.walk && fall.walk[s > 0 ? "L" : "R"]; let kneel = null; if (!front && !k.walk) { const y = FLOOR + (fall.above || 0) + 0.68, dx = s * k[9] - hip.x, dy = y - hip.y; kneel = v3([s * k[9], y, hip.z + Math.sqrt(Math.max(0.5, THIGH * THIGH - dx * dx - dy * dy))]); const back = v3([s * (k[11] - k[9]), k[10] - 0.68, 0]); back.z = -Math.sqrt(SHIN * SHIN - back.x * back.x - back.y * back.y); foot.copy(kneel).add(back); } if (tread) { foot.x = s * mix(1.1, k[c], fall.walk.near); foot.y += tread.y; foot.z += FROM + tread.z * STEP - UPRIGHT[2]; }
      // when he turns on the spot his feet go round with him, one small step after the other
      if (Math.abs(me.turn) > 0.002) { const u = fall.side * (k[6] - k[9]) / 2, v = (k[8] + k[11]) / 2; foot.x -= u; foot.z -= v; foot.applyQuaternion(mine); foot.x += u; foot.z += v; foot.y += 0.45 * clamp(Math.abs(me["turn~"] || 0) / 2.5) * Math.max(0, Math.sin(me.turn * 5 + (s > 0 ? 0 : Math.PI))); }
      // in the air the legs hang, a little drawn up, and reach for the floor
      foot.lerp(v3([s * 0.4, -(front ? 7.75 : 7.7) + (front ? 4.0 : 3.7) * fall.tuck, (front ? 0.15 : -0.2) + (front ? 2.3 : 1.7) * fall.tuck]).applyQuaternion(way).add(hip), air); const m = me[s > 0 ? "L" : "R"]; if (me.legs > 0.002) foot.lerp(hip.clone().addScaledVector(m.thigh, THIGH).addScaledVector(m.shin, SHIN), me.legs); if (sky.on > 0.002) { const late = Math.sin(sky.t * 2.5 - 1.1) * 0.5 / (1 + 0.16 * sky.t); foot.x += sky.x * sky.on; const jolt = sky.jolt[s > 0 ? 0 : 1]; foot.lerp(hip.clone().add(V1.set(s * 0.95 - late * sky.on, -7.6 + (front ? 0.2 : 0) + 0.12 * Math.sin(sky.t * 5 + s) + 0.9 * jolt, -0.6 + s * late * 0.5 - 1.1 * jolt).applyQuaternion(way)), sky.on); } if (carried.on > 0.002) { const a = carried.t * (5.5 + 2 * clamp(carried.speed * 2)) + (s > 0 ? 0 : Math.PI), w = 0.35 + 0.65 * clamp(carried.speed * 2 + 1 - ramp(carried.t, 0.3, 1.3)); foot.lerp(hip.clone().add(V1.set(s * 0.75, -7.1 + 0.9 * w * Math.max(0, Math.sin(a)), -0.5 + 1.9 * w * Math.cos(a)).applyQuaternion(way)), carried.on); }      // carried, his legs kick; off the floor his legs hang, a little apart, and swing a little late; the one that lost its jet kicks
      // the slip: both feet shoot forward, one farther than the other; then he takes them back, one step after the other
      let slid = 0; if (sky.stand >= 0) { const st = sky.stand, a = front ? 1.15 : 1.65, home = ramp(st, a, a + 0.42); slid = ramp(st, 0, 0.55) * (1 - home); foot.x += slid * fall.side * (front ? 1.2 : 0.9); foot.z += slid * (front ? 3.4 : 2.0); foot.y += 0.55 * Math.sin(home * Math.PI) + (front ? 0.5 * Math.exp(-(((st - 0.62) / 0.16) ** 2)) : 0); }
      if (foot.y < FLOOR + M.legs.ankle) foot.y = FLOOR + M.legs.ankle;
      const to = foot.clone().sub(hip), dist = clamp(to.length(), 0.5, THIGH + SHIN - 0.02); to.normalize(); foot.copy(hip).addScaledVector(to, dist);
      const a = (THIGH * THIGH - SHIN * SHIN + dist * dist) / (2 * dist), out = v3([s * k[18 + (front ? 0 : 1)], 0.05, 1]).applyQuaternion(way); if (kneel) out.lerp(kneel.clone().sub(hip).normalize(), 1 - air); if (me.legs > 0.002) out.lerp(m.thigh.clone().multiplyScalar(3).add(V1.set(s * 0.05, 0, 0.35).applyQuaternion(mine)).addScaledVector(to, -3 * m.thigh.dot(to)), me.legs); out.addScaledVector(to, -out.dot(to)).normalize();
      const knee = hip.clone().addScaledVector(to, a).addScaledVector(out, Math.sqrt(Math.max(0, THIGH * THIGH - a * a))), down = knee.clone().sub(hip).normalize(), on = foot.clone().sub(knee).normalize();
      // the front of the thigh and the shin stay in the plane the knee bends in
      const fore = out.clone().multiplyScalar(0.8).add(V1.set(s * 0.1, 0, 0.2).applyQuaternion(way)), hinge = down.clone().cross(fore).normalize();
      g.thigh.position.copy(hip); g.thigh.quaternion.copy(facing(down, hinge.clone().cross(down)));
      g.shin.position.copy(knee); g.shin.quaternion.copy(facing(on, hinge.clone().cross(on)));
      g.knee.position.copy(knee); g.knee.quaternion.copy(g.thigh.quaternion).slerp(g.shin.quaternion, 0.5);
      // the foot: flat, or up on its toes, which stay on the floor
      const turn = s * (front ? 0.12 : 0.1), tip = toes * 1.15 * (1 - air) + air * 0.3 + sky.on * 0.32 - 0.3 * slid + (tread ? tread.tip : 0);
      g.foot.position.copy(foot); g.foot.quaternion.setFromAxisAngle(V1.set(0, 1, 0), turn).multiply(T1.setFromAxisAngle(V1.set(1, 0, 0), tip + fall.tuck * 0.9)).premultiply(way);
      g.toe.position.set(...M.legs.toe); g.toe.position.x *= s; g.toe.position.applyQuaternion(g.foot.quaternion).add(foot);
      g.toe.quaternion.setFromAxisAngle(V1.set(0, 1, 0), turn).multiply(T1.setFromAxisAngle(V1.set(1, 0, 0), tip * 0.15 + air * 0.3 + fall.tuck * 0.9)).premultiply(way);
      g.at = knee; g.out = out;
    }
  }
  /* ---------- his hands. The one on the right of the screen: zoom in and out again, and it goes down, once, and stays.
     Each hand shoots only when you click it: it goes up to the front, shoots, and goes down again ---------- */
  const FIRE = 0.66, LOWER = FIRE + 0.6, IN = 0.82, OUT = 0.93;                       // seconds from the hand closing to the shot; how near counts as in, and as out
  const REACH = [-0.19, -0.16, 1];                             // the straight arm: which way it points from his shoulder: to the front, both hands in the middle beside the light in his chest
  let dips = 0, inside = false, out = false, wave = false, rest = 0, gun = 0, other = 0, kick = 0;
  const arms = [1, -1].map((s) => ({ s, loaded: false, shot: -1, kick: 0, p: null }));      // each hand has its own shot, one at a time; 1 is the one on the right of the screen
  // both hands together: light streams from both palms for as long as your two open hands are up. s: since when; k: how strong; off: going out
  // want and aim: where each beam goes, from the middle of the screen (as arms: first the one on the right), in widths and heights of it
  const beam = { on: false, s: 0, k: 0, want: [[0, 0], [0, 0]], aim: [[0, 0], [0, 0]] }, CHARGE = 0.45;
  function stream(on, to) {
    if (on && to) { beam.want = [to.right, to.left].map((p) => [clamp(p[0], -0.47, 0.47), clamp(p[1], -0.62, 0.46)]); }
    if (!on) { beam.on = false; return true; }
    if (beam.on) return true; if (!heart() || sky.t >= 0 || carried.held || carried.h || fallT < HIT + 6 + HOLDS) return false;
    for (const a of arms) { a.loaded = false; a.shot = -1; } if (beam.k <= 0) { beam.s = 0; beam.aim = [[0, 0], [0, 0]]; } beam.on = true; return true;
  }
  function armStep(dt) {
    if (beam.on && (sky.t >= 0 || fallT < HIT + 6 + HOLDS)) beam.on = false; if (beam.on || beam.k > 0) beam.s += dt;
    if (beam.on || beam.k > 0) { const slow = 1 - Math.exp(-dt * 8), [a, b] = beam.want, far = Math.hypot(a[0] - b[0], a[1] - b[1]), part = ramp(far, 0.06, 0.24);      // two hands that move together make two beams that meet; well apart, each goes its own way
      beam.aim.forEach((p, i) => p.forEach((v, j) => { p[j] += (mix((a[j] + b[j]) / 2, beam.want[i][j], part) - v) * slow; })); }
    else beam.want = beam.aim = [[0, 0], [0, 0]];
    beam.k = clamp(beam.k + (beam.on && beam.s > CHARGE ? dt / 0.12 : beam.on ? 0 : -dt / 0.3)); if (beam.on && me.on < 0.5) out = wave = true;
    if (sky.t >= 0) out = wave = false;
    if (fallT < HIT + 6 + HOLDS) { gun = other = kick = 0; dips = rest = 1; inside = out = wave = false; for (const a of arms) { a.loaded = false; a.shot = -1; a.kick = 0; } return; }
    if (!inside && zoomTo < IN) { inside = true; dips++; } else if (inside && zoomTo > OUT) inside = false;
    if (!inside && dips) rest = clamp(rest + dt / 1.1); gun = clamp(gun + (out ? dt : -dt) / 0.6); other = clamp(other + (wave ? dt : -dt) / 0.6);
    for (const a of arms) {
      if (a.loaded && (a.s > 0 ? gun : other) >= 1) { a.loaded = false; a.shot = 0; }
      const was = a.shot; if (a.shot >= 0 && (a.shot += dt) > 2.4) a.shot = -1;
      if (was >= 0 && was < LOWER && a.shot >= LOWER && !a.loaded) { if (a.s > 0) { out = false; dips = dips || 1; } else wave = false; }      // the shot is gone: his hand goes down
      a.kick = Math.max(a.shot > FIRE ? Math.exp(-(a.shot - FIRE) * 6) : 0, beam.k * (0.36 + 0.05 * Math.sin(beam.s * 41 + a.s)));
    }
    kick = Math.max(arms[0].kick, arms[1].kick);
  }
  // sudden: your own hand has closed and opened, so the shot leaves his hand where it is
  function fire(side, sudden) {
    if (sky.t >= 0 || beam.on || beam.k > 0) return false;
    const a = arms[side === "left" ? 1 : 0], b = arms[side === "left" ? 0 : 1]; if (!heart() || carried.held || carried.h || a.loaded || (a.shot >= 0 && a.shot < 1.3)) return false;
    if (b.loaded || (b.shot >= 0 && b.shot < FIRE + 0.35)) return false;      // one hand at a time: never both together
    if (sudden && me.on > 0.5) { a.shot = FIRE - 0.2; return true; }
    a.loaded = true; if (a.s > 0) out = true; else wave = true; return true;
  }
  /* ---------- he copies you: what the camera saw (from robot-hands.js), as in a mirror, and smoothed. L is the side on the right of the screen.
     arm: which way the upper arm and the forearm point; hand: which way the fingers and the palm point, and how far each finger is bent; legs only when they are seen ---------- */
  const me = { on: 0, legs: 0, x: 0, lean: 0, bow: 0, turn: 0, look: 0, goal: 0, nod: 0, tilt: 0, seen: null, L: null, R: null };
  const RELAXED = [[4, 10, 12], [14, 18, 12], [16, 21, 14], [18, 24, 16], [20, 27, 18]];
  function meSide(s) { return { arm: 0, up: v3([s * 0.2, -1, 0]), fore: v3([s * 0.1, -1, 0.2]), hand: 0, dir: v3([0, -1, 0]), face: v3([-s, 0, 0]), curl: Array.from({ length: 5 }, () => [8, 12, 10]), splay: [0, 4, 0, -4, -9], thumb: [v3([0.55, 0.82, 0.15]), v3([0.35, 0.92, 0.15]), v3([0.4, 0.9, 0.12])], own: 0, thigh: v3([0, -1, 0]), shin: v3([0, -1, 0]) }; }
  const mine = new THREE.Quaternion(), way = new THREE.Quaternion(), near0 = (a) => Math.atan2(Math.sin(a), Math.cos(a));      // mine: how far he has turned with you; way: that and the flip
  function copy(seen) { me.seen = seen; return !!heart(); }
  function meStep(dt) {
    if (!me.L) { me.L = meSide(1); me.R = meSide(-1); }
    const q = fallT >= STANDS ? (sky.t >= 0 ? flying(me.seen) : carried.h > 0.05 ? dangle(me.seen) : me.seen) : null, slow = 1 - Math.exp(-dt * 4), to = (n, v) => { me[n] += (v - me[n]) * slow; };
    // like a weight on a spring that never swings over: it starts and stops softly, so the few looks a second the camera gets make one smooth movement
    const soft = (o, key, want, time) => { const w = 2 / time, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), id = key + "~", c = o[key] - want, t = ((o[id] || 0) + w * c) * dt; o[id] = ((o[id] || 0) - w * t) * e; o[key] = want + (c + t) * e; };
    const go = (o, d, time) => { soft(o, "x", d[0], time); soft(o, "y", d[1], time); soft(o, "z", d[2], time); };
    to("on", q ? 1 : 0); to("legs", q && q.legs ? 1 : 0); for (const n of ["lean", "bow"]) soft(me, n, q ? q[n] : 0, 0.32);
    // all the way round, always the short way from where he is; to shoot at you he faces you
    { const shoots = beam.on || beam.k > 0 || arms.some((a) => a.loaded || (a.shot >= 0 && a.shot < LOWER)), was = me.goal || 0; me.goal = was + near0((q && !shoots ? q.turn : 0) - was); soft(me, "turn", me.goal, 0.24); const n = Math.round(me.turn / (2 * Math.PI)) * 2 * Math.PI; if (n && Math.abs(me.turn - n) < 1) { me.turn -= n; me.goal -= n; } mine.setFromAxisAngle(V1.set(0, 1, 0), me.turn); } for (const n of ["nod", "tilt"]) soft(me, n, q ? q[n] : 0, 0.2); soft(me, "look", q ? clamp(near0(q.yaw - q.turn), -1.2, 1.2) : 0, 0.2); soft(me, "x", q ? q.x : 0, 0.45);
    for (const s of ["L", "R"]) {
      const m = me[s], a = q && q[s]; m.arm += ((a && a.up ? 1 : 0) - m.arm) * slow; m.hand += ((a && a.dir ? 1 : 0) - m.hand) * slow;
      if (a && a.up) { go(m.up, a.up, 0.13); go(m.fore, a.fore, 0.11); } const h = a && (a.show || a), slack = h && h.rough ? 0.55 : 1; m.own += ((h && h.thumb ? 1 : 0) - m.own) * slow;
      if (h && h.dir) { go(m.dir, h.dir, 0.14 / slack ** 2); go(m.face, h.face, 0.16 / slack ** 2); (h.curl || RELAXED).forEach((c, i) => c.forEach((v, j) => soft(m.curl[i], j, v, 0.11))); if (h.thumb) { h.splay.forEach((v, i) => soft(m.splay, i, v, 0.14)); h.thumb.forEach((v, i) => go(m.thumb[i], v, 0.13)); } }
      if (a && a.thigh) { go(m.thigh, a.thigh, 0.24); go(m.shin, a.shin, 0.24); }
    }
  }
  // standing by himself he is never quite still: he breathes, his weight goes from one leg to the other, he looks about and blinks
  const life = { on: 0, breath: 0, side: 0, yaw: 0, nod: 0, blink: 0 };
  function lifeStep(now) {
    const w = life.on = fallT > 0 ? ramp(fallT, STANDS - 0.6, STANDS + 1.2) : 0, own = w * (1 - me.on), look = (n) => { const h = Math.sin(n * 127.1) * 43758.5; return (h - Math.floor(h)) * 2 - 1; }, part = now / 3.4, n = Math.floor(part), k = ramp(part - n, 0, 0.16);
    life.breath = w * (0.5 - 0.5 * Math.cos(now * 1.55 + 0.35 * Math.sin(now * 1.55))); life.side = own * (Math.sin(now * 0.42) * 0.7 + Math.sin(now * 0.93 + 1) * 0.3);
    life.yaw = own * mix(look(n), look(n + 1), k) * 0.17; life.nod = own * mix(look(n + 40), look(n + 41), k) * 0.06;
    const b = now / 3.1 + 0.25 * Math.sin(now * 0.37), bk = (b - Math.floor(b)) * 3.1; life.blink = w * (bk < 0.2 ? Math.sin(bk / 0.2 * Math.PI) : 0);
  }
  // his hands go up or down: "right" is the one on the right of the screen; not while it shoots
  function lift(side, up) {
    if (!heart()) return null; const a = arms[side === "left" ? 1 : 0]; if (!up && (a.loaded || (a.shot >= 0 && a.shot < FIRE + 0.5))) return true;
    if (a.s < 0) return (wave = up); if (!up && out) dips = dips || 1; return (out = up);
  }
  // what the page needs to draw the shot: how far it is, where the palm is, and points on its way past the camera (k: 0 to 1)
  function shooting(side) {
    const { shot, p: palm } = side ? arms[side === "left" ? 1 : 0] : arms.find((a) => a.shot >= 0) || arms[0]; if (shot < 0 || !palm) return null;
    return { s: shot, fire: FIRE, at: path(palm) };
  }
  function path(palm, to = [0, 0]) {
    const far = Math.max(1.5, -palm.clone().applyMatrix4(camera.matrixWorldInverse).z), a = at(palm.x, palm.y, palm.z);
    return (k) => { const e = 1 - (1 - k) ** 2; return { x: mix(a[0], 0.5 + to[0], e), y: mix(a[1], 0.5 + to[1], e), unit: 0.5 / (VIEW.y * far * Math.pow(1.3 / far, k)) * mix(carried.k, 1, k) }; };      // it ends in the middle of the screen, close to you; unit: one unit there, in heights of the screen
  }
  // the same for the light that streams from both: load, 0 to 1, while it gathers; k: its strength
  function streaming() { return (beam.on || beam.k > 0) && arms[0].p && arms[1].p ? { on: beam.on, s: beam.s, k: beam.k, load: beam.on ? clamp(beam.s / CHARGE) : beam.k, aim: [0, 1].map((j) => aimOf(0)[j] + aimOf(1)[j]), at: arms.map((a, i) => path(a.p, beam.aim[i])) } : null; }
  // the arms as he lands: one fist hammers into the floor, the other arm is thrown back; then a hand on the knee, and both hang
  function limpArms(now) {
    const w = fall.limp; if (w <= 0) return; way.copy(mine).multiply(turnOver);
    const J0 = M.joints, k = fall.key, back = robot.quaternion.clone().invert(), turnBack = (a) => v3(a).normalize().applyQuaternion(way).applyQuaternion(back), slam = fall.into || 0, be = (a, b) => a.map((v, i) => mix(v, b[i], slam)), aimed = fall.aim || 0;
    for (const side of ["L", "R"]) {
      const s = side === "L" ? 1 : -1, flip = (a) => v3([s * a[0], a[1], a[2]]), Sr = flip(J0.shoulder), Er = flip(J0.elbow), Wr = flip(J0.wrist), front = s === fall.side;
      const fingers = M.fold[side].fingers, mid = v3(fingers[2][1][1]).sub(v3(fingers[2][0][1])).normalize(), palm = v3(fingers[2][0][2]).cross(mid).normalize();
      const hand = robot.pose8[M.bones.indexOf("wrist." + side)], knee = front ? clamp(k[13]) : 0, hang = clamp(front ? k[14] : k[15]);
      { const m = me[side]; robot.pose8[M.bones.indexOf("upperarm01." + side)].p.add(V1.set(s * 0.12, 1.15, 0).multiplyScalar(me.on * m.arm * ease(clamp((m.up.y - 0.1) / 0.8)))); }      // an arm held up high lifts its shoulder
      const leg = legs[side], shoulder = robot.localToWorld(place(robot.pose8[M.bones.indexOf("upperarm01." + side)], Sr.clone())), sway = Math.sin(now * 1.1 + s) * 0.04;
      // where the wrist goes, in the room
      const tk = fall.tuck, jet = fall.spread, fly = V1.set(s * mix(2.5, 2.0, tk), mix(-2.45, -2.3, tk) + 4.2 * Math.sin(clamp((fallT - 0.7) / 0.7) * Math.PI), mix(0.1, 2.3, tk)).applyQuaternion(way).add(shoulder), target = front ? fly.clone().lerp(V2.set(s * 3.5, 2.1, -2.6).add(shoulder), slam) : fly.clone().lerp(V2.set(s * k[16], FLOOR + 0.86 + (fall.above || 0), k[17]), slam);
      if (knee) target.lerp(leg.at.clone().add(V1.set(s * 0.1, 0.95, -0.25)), knee);
      if (hang) target.lerp(V1.copy(shoulder).add(V2.set(s * 0.78, -3.6 + (fall.walk ? 0.22 * Math.abs(fall.walk.wide) * fall.walk.go : 0), 0.45 + sway - (fall.walk ? s * fall.walk.wide * 1.45 * fall.walk.go : 0)).applyQuaternion(mine)), hang);
      const W = place(hand, Wr.clone()).lerp(robot.worldToLocal(target), w), rested = ease(rest), up = ease(s > 0 ? gun : other), last = s > 0 ? ramp(fall.last || 0, 0.1, 0.95) * (1 - rested) * (1 - up) : 0;
      const aim = s > 0 ? Math.max(aimed * (1 - rested), up) : up, { shot, kick: back2 } = arms[s > 0 ? 0 : 1], shut = shot >= 0 ? ramp(shot, 0, 0.35) * (1 - ramp(shot, FIRE - 0.04, FIRE + 0.05)) : 0, grip = s < 0 ? aimed * (1 - up) : 0, from = robot.worldToLocal(shoulder.clone());
      if (aim) W.lerp(V2.copy(from).add(V3.set(s * 0.95, 0.62, 3.6)), aim); const [ax, ay] = aimOf(s > 0 ? 0 : 1), high = Math.max(0, -ay) / 0.62; if (up)      // for light that goes up he lifts his arms beside his head, so that it never crosses his face
        W.lerp(V2.copy(from).add(V3.set(s * (REACH[0] + 0.62 * ramp(high, 0, 0.6)) + ax * 1.3, mix(REACH[1], 0.3, clamp((1 - zoomed) / 0.7)) - ay * 0.95 + 1.1 * high, REACH[2]).normalize().multiplyScalar((Sr.distanceTo(Er) + Er.distanceTo(Wr)) * (1 - 0.1 * back2))), up); if (grip) W.lerp(V2.copy(from).add(V3.set(-1.2, -3.35, -0.7)), grip);      // he holds one palm out, the other hand is a fist
      if (last) W.lerp(V2.set(1.0, 6.62, 3.4), last).add(V2.set(0.5, 0, 1).multiplyScalar(Math.sin(last * Math.PI) * 0.7));      // the raised hand of the last picture
      const m = me[side], cw = me.on * m.arm * (1 - up), here = (v) => v.clone().applyQuaternion(back), bent = V2.set(0, 0, 0).clone();
      if (cw > 0.002) {                                          // your arm: the same two directions, with his own lengths; not through his chest
        const L1 = Sr.distanceTo(Er), L2 = Er.distanceTo(Wr), E = from.clone().addScaledVector(here(m.up).normalize(), L1), C = E.clone().addScaledVector(here(m.fore).normalize(), L2 * (1 - 0.18 * back2)); if (Math.abs(C.x) < 1.7 && C.y > 1.6 && C.y < 6.9) C.z = Math.max(C.z, 2.3 - 0.35 * Math.abs(C.x));
        bent.copy(E.sub(from)).normalize().addScaledVector(C.clone().sub(from).normalize(), -E.dot(C.clone().sub(from).normalize()) / Math.max(1e-3, E.length())).add(V3.set(s * 0.04, -0.06, -0.06)).normalize(); W.lerp(C, cw);
      }
      // the hand: open and thrown back, or a fist with the knuckles down; over the knee; at his side with the thumb to the front
      const dir = turnBack(be([mix(s * 0.62, s * 0.92, jet), mix(-0.78, -0.12, jet), 0.1], front ? [s * 0.8, 0.36, -0.5] : [0, -1, 0.12])).lerp(turnBack([-s * 0.1, -0.7, 0.75]), knee).lerp(turnBack([s * 0.06, -1, 0.1]), hang).lerp(V2.set(s * 0.08, 0.97, -0.05), aim).lerp(V2.set(-0.25, -0.95, 0.05), grip).lerp(V2.set(0.18, 0.9, 0.39), last); if (cw > 0.002) dir.normalize().lerp(here(m.fore.clone().lerp(m.dir, m.hand)), cw); dir.normalize();
      const face = turnBack(be([mix(-s * 0.75, -s * 0.12, jet), mix(-0.6, -1, jet), mix(-0.25, 0, jet)], front ? [-s * 0.55, -0.75, -0.3] : [-s * 0.35, -0.1, -1])).lerp(turnBack([-s * 0.1, -0.7, -0.7]), knee).lerp(turnBack([-s * 0.95, 0, -0.3]), hang).lerp(V2.set(s * 0.1 + ax * 1.1, 0.04 - ay * 0.8, 1), aim).lerp(V2.set(0.85, -0.2, 0.3), grip).lerp(V2.set(-0.02, -0.39, 0.92), last); if (cw > 0.002) { const high = clamp(m.fore.y * 1.5 + 0.6); face.normalize().lerp(here(v3([-s * (1 - high), 0, mix(-0.3, 1, high)]).applyQuaternion(mine).lerp(m.face, m.hand)), cw); }
      face.addScaledVector(dir, -face.dot(dir)).normalize();
      const elbow = turnBack(be([s * 0.2, 0.1, -1], front ? [s * 0.25, 1, -0.6] : [s, 0.15, -0.35])).lerp(turnBack([s * 0.8, 0.1, -0.7]), knee).lerp(turnBack([s * 0.35, 0, -1]), hang).lerp(V2.set(s * 0.7, -0.75, 0), aim).lerp(V2.set(-0.6, 0, -1), grip).lerp(V2.set(0.35, -1, 0), last); if (cw > 0.002) elbow.normalize().lerp(bent, cw);
      pose(side, Sr, Er, Wr, W, hand.q.clone().slerp(turnTo(mid, palm, dir, face), w), palm, elbow, w, cw > 0.002 ? { dir, face, k: cw } : null);
      // the fingers: spread, shut into a fist, or relaxed and never quite still
      const base = be([10, 14, 10], [84, 96, 62]), mixed = (j) => mix(mix(mix(base[j], [16, 30, 22][j], knee), [14, 20, 14][j], hang), [3, 7, 5][j], Math.max(last, aim)) + [70, 76, 48][j] * Math.max(grip, shut), thumb = (j) => mix(mix([2, 6, 8][j], [22, 44, 46][j], slam), [6, 10, 12][j], Math.max(knee, hang)) * (1 - 0.7 * Math.max(last, aim)) + [12, 30, 32][j] * Math.max(grip, shut);
      const own = cw * m.hand * (1 - shut);
      const real = own * m.own, frame = real > 0.002 ? frameOf(side) : null, turns = frame ? thumbTurns(side, m.thumb).map((q) => new THREE.Quaternion().slerp(q, real)) : null;
      fingers.forEach((finger, i) => curlFinger(finger, [0, 1, 2].map((j) => own * (i ? m.curl[i][j] - m.own * (frame ? frame.rest[i].bent[j] : 0) : m.curl[i][j] * (1 - m.own)) + (1 - own) * w * (i ? mixed(j) * (slam < 0.5 || hang > 0.5 ? 0.75 + 0.17 * i : 1) + Math.sin(now * 0.9 - i * 0.7) * 1.5 * hang : thumb(j))), !frame ? null : i ? [new THREE.Quaternion().setFromAxisAngle(frame.over, (frame.rest[i].aside - m.splay[i]) * clamp(1 - m.curl[i][0] / 80) * real * RAD)] : turns));
    }
  }
  // the floor he lands on: dark and a little glossy, a pool of light, his shadow, and darkness all round
  // the smoke thrown up as he lands: soft puffs, each a ball of cloud with light on top and shade below
  let smoke = null, veil = 0;                                      // veil: how much of the picture is behind the smoke, and so out of focus
  function puffs() {                                              // four different puffs in one picture: which way each point faces, how much light reaches it, how thick it is
    const S = 192, N = S * 2, px4 = new Uint8Array(N * N * 4), g = new Float32Array(4096); let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 4096; i++) g[i] = rnd();
    const n = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), a = ease(x - X), b = ease(y - Y), v = (i, j) => g[((X + i) & 63) + ((Y + j) & 63) * 64]; return mix(mix(v(0, 0), v(1, 0), a), mix(v(0, 1), v(1, 1), a), b); };
    const wisps = (x, y) => { let s = 0, a = 0.5; for (let o = 0; o < 4; o++) { s += a * n(x, y); const q = x * 1.6 - y * 1.2 + 11.3; y = x * 1.2 + y * 1.6 + 5.7; x = q; a *= 0.5; } return s; };
    for (let c = 0; c < 4; c++) {
      const h = new Float32Array(S * S), at = (x, y) => h[clamp(y, 0, S - 1) * S + clamp(x, 0, S - 1)];
      const balls = [[0, 0, 0.42, 0]]; for (let k = 0; k < 52; k++) { const big = k < 14, a = rnd() * 6.283, d = big ? 0.2 + 0.24 * rnd() : 0.18 + 0.44 * Math.sqrt(rnd()); balls.push([Math.cos(a) * d, Math.sin(a) * d, big ? 0.17 + 0.1 * rnd() : 0.07 + 0.07 * rnd(), Math.sqrt(Math.max(0, 0.3 - d * d)) * 0.55]); }      // round heads on round heads, as smoke billows
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let u = x / S * 2 - 1, v = y / S * 2 - 1; const rim = clamp((1 - Math.hypot(u, v)) * 4), w = wisps(u * 4 + 20 + c * 9, v * 4 + 9); u += (w - 0.47) * 0.16; v += (wisps(u * 4 + 50, v * 4 + c * 9) - 0.47) * 0.16; let top = 0, all = 0; for (const [bx, by, br, bz] of balls) { const q = 1 - ((u - bx) ** 2 + (v - by) ** 2) / (br * br); if (q > 0) { top = Math.max(top, bz + br * Math.sqrt(q)); all += q * q * br; } } h[y * S + x] = (0.62 * top + 0.55 * Math.min(0.6, all)) * (0.8 + 0.4 * w) * rim; }
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const v = at(x, y), dx = (at(x + 3, y) - at(x - 3, y)) * 7, dy = (at(x, y + 3) - at(x, y - 3)) * 7, l = 1 / Math.sqrt(dx * dx + dy * dy + 1); let up = 0; for (let k = 1; k < 7; k++) up += Math.max(0, at(x, y + k * 6) - v * 0.7);
        const o = ((y + (c >> 1) * S) * N + x + (c & 1) * S) * 4; px4[o] = 127.5 - 127 * dx * l; px4[o + 1] = 127.5 - 127 * dy * l; px4[o + 2] = 255 * Math.exp(-up * 0.8); px4[o + 3] = 255 * ease(clamp(v * 2.1));
      }
    }
    const t = new THREE.DataTexture(px4, N, N); t.magFilter = 1006; t.minFilter = 1008; t.generateMipmaps = true; t.needsUpdate = true; return t;
  }
  function smokeBuild() {
    const map = puffs(); let r = 99; const rnd = (a, b) => a + (b - a) * ((r = (r * 16807) % 2147483647) / 2147483647);
    const cloud = (list, move, over, open) => {
      list.sort((a, b) => a.z - b.z); const n = list.length, pos = new Float32Array(n * 12), pa = new Float32Array(n * 16), pb = new Float32Array(n * 16), ix = new Uint16Array(n * 6);
      list.forEach((p, i) => { const turn = rnd(0, 6.28), spin = rnd(-1, 1); for (let k = 0; k < 4; k++) { pos.set([k & 1 ? 1 : -1, k & 2 ? 1 : -1, i % 4], (i * 4 + k) * 3); pa.set([p.x, p.y, p.z, p.r], (i * 4 + k) * 4); pb.set([turn, p.fast || 0, spin, p.late || 0], (i * 4 + k) * 4); } ix.set([0, 1, 2, 2, 1, 3].map((k) => k + i * 4), i * 6); });
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("pa", new THREE.BufferAttribute(pa, 4)); g.setAttribute("pb", new THREE.BufferAttribute(pb, 4)); g.setIndex(new THREE.BufferAttribute(ix, 1));
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: !over, uniforms: { map: { value: map }, age: { value: 0 }, amt: { value: 0 }, thick: { value: 0 } },
        vertexShader: `attribute vec4 pa, pb; uniform float age, amt, thick; varying vec2 at, mid; varying vec4 way; varying float a, high, side;
          void main() { vec3 c = pa.xyz; float size = pa.w, turn = pb.x + pb.z * age * .05; a = amt; ${move}
            float s = sin(turn), k = cos(turn); way = vec4(k, s, -s, k); vec2 q = position.xy; mid = q; at = (q * .49 + .5 + vec2(mod(position.z, 2.), floor(position.z / 2.))) * .5; q = vec2(q.x * k - q.y * s, q.x * s + q.y * k) * size; high = c.y + q.y; side = abs(c.x + q.x);
            vec4 v = modelViewMatrix * vec4(c.x, c.y + ${FLOOR.toFixed(2)}, c.z, 1.); v.xy += q; gl_Position = projectionMatrix * v; if (a < .004) gl_Position = vec4(2., 2., 2., 1.); }`,
        fragmentShader: `uniform sampler2D map; uniform float thick; varying vec2 at, mid; varying vec4 way; varying float a, high, side;
          void main() { vec4 t = texture2D(map, at); vec2 n = t.xy * 2. - 1.; n = n.x * way.xy + n.y * way.zw; float light = clamp(.5 + .42 * n.y + .2 * n.x, 0., 1.) * mix(.55, 1., t.z);
            float k = pow(t.a, 1. + 1.6 * (1. - a)) * a * smoothstep(1., .62, length(mid)) ${open ? "* smoothstep(4., 15., side)" : ""} * ${over ? "mix(smoothstep(0., 6., high), 1., thick)" : "smoothstep(-.1, 1.3, high)"}; gl_FragColor = vec4(mix(vec3(.035, .042, .058), vec3(.46, .5, .58), light * light * (3. - 2. * light)) * ${over ? "1." : "(.75 + .5 * exp(-high * .16))"}, k * ${over ? ".9" : ".62"}); }` }));
      m.frustumCulled = m.visible = false; if (over) m.renderOrder = 9; scene.add(m); return m;
    };
    const wall = [], front = [], bank = [];
    for (let i = 0; i < 20; i++) { const s = i % 2 ? 1 : -1; wall.push({ x: s * rnd(2, 24), y: rnd(0.8, 2.4), z: rnd(-5, -3.2), r: rnd(3.5, 6), fast: rnd(2.8, 4.2) }); }      // what the blow throws out along the floor
    for (let i = 0; i < 34; i++) { const x = rnd(-17, 17); wall.push({ x, y: rnd(2, 15) * (1 - 0.4 * Math.abs(x) / 17), z: rnd(-8, -4), r: rnd(5.5, 9), fast: rnd(1.5, 2.6) }); }           // and what rises behind him
    for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1; front.push({ x: s * rnd(9, 22), y: rnd(0.3, 2.2), z: rnd(6, 9.4), r: rnd(2.4, 5.2), fast: rnd(1.8, 3.8) }); }                    // a little in front, at both sides
    for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) { const x = (i - 3.5) * 6.6 + rnd(-2.2, 2.2), y = j * 4.6 - 2 + rnd(-1.5, 1.5); bank.push({ x, y, z: rnd(8.5, 12.5), r: rnd(6.5, 9.5), late: 0.3 * j / 5 + rnd(0, 0.5) }); }
    const burst = "float g = 1. - exp(-age * pb.y); c.x *= g; c.y = c.y * (1. - exp(-age * 1.3)) + age * .28; size *= .3 + .7 * (1. - exp(-age * 1.9)) + .02 * age; a *= smoothstep(0., .12, age);";
    // the bank never moves sideways: each puff comes and goes where it is, spreading a little as it thins
    smoke = { wall: cloud(wall, burst), front: cloud(front, burst, false, true), bank: cloud(bank, "a = smoothstep(0., .62, amt * 1.55 - pb.w); a *= a; size *= 1.12 - .12 * a;", true) };
    const flat = smoke.haze = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { amt: { value: 0 } }, vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: "varying vec2 p; uniform float amt; void main() { gl_FragColor = vec4(.13, .145, .18, amt * smoothstep(1., .55, length(p / vec2(36., 21.)))); }" }));      // so that nothing of him shows between the puffs
    flat.position.set(0, FLOOR + 9, 8); flat.renderOrder = 8; flat.visible = false; scene.add(flat); smoke.all = [smoke.wall, smoke.front, smoke.bank, flat];
  }
  function smokeMove() {                                           // left: how much of the cloud behind him is to be seen; many puffs lie over each other, so each must thin out much sooner
    const u = fallT - HIT, on = fallT >= 0 && u > 0, gone = u > HIDE, full = on ? clamp((u - 0.7) / 4.1) * (1 - clamp((u - WALK - 0.3) / (ARRIVES + 2.4 - WALK))) : 0, left = on ? 1 - clamp((u - ARRIVES + 1.2) / 7) : 0, amt = Math.min(1, (1 - (1 - left) ** (1 / 5)) / 0.6), put = (m, a) => { m.visible = a > 0.004; const w = m.material.uniforms; w.amt.value = a; if (w.age) w.age.value = Math.max(0, u); };
    put(smoke.wall, full > 0.995 ? 0 : amt); put(smoke.front, full > 0.995 ? 0 : amt * (1 - ramp(u, WALK + 1, ARRIVES + 2))); put(smoke.bank, full); put(smoke.haze, clamp((full - 0.2) / 0.78) ** 2); veil = clamp((full - 0.2) / 0.75) ** 1.5; smoke.bank.material.uniforms.thick.value = veil;
    smoke.wall.position.z = gone ? -11 : 0;      // once he is hidden the wall stands behind the place he comes from
    // what is seen of him first: the light in his chest, dim and then bright; then his eyes; then the smoke opens
    const lamp = post.last.uniforms, there = 1 - ramp(u, WALK + 1.8, ARRIVES), blink = (s) => (s < 0 ? 0 : s < 0.32 ? (Math.sin(s * 60) > 0 ? 0.8 : 0.15) : 1), chest = on ? ramp(u, HIDE + 0.25, HIDE + 1) * there * (0.85 + 0.15 * Math.sin(u * 7)) : 0, eyes = on ? blink(u - WALK - 0.2) * there : 0;
    lamp.asp.value = VIEW.x / VIEW.y; lamp.lampSize.value = 0.87 * carried.k / (VIEW.y * camera.position.distanceTo(V1.copy(reactor.position).applyMatrix4(robot.matrixWorld)) / 16); const spot = (w, p, k) => { if (k > 0.002) { const a = at(p.x, p.y, p.z); w.value.set(a[0], 1 - a[1], k); } else w.value.set(0, 0, 0); };
    spot(lamp.lamp0, V1.copy(reactor.position).applyMatrix4(robot.matrixWorld), chest); spot(lamp.lamp1, robot.localToWorld(place(parts.eyeL, V1.copy(J.eyeL))), eyes); spot(lamp.lamp2, robot.localToWorld(place(parts.eyeR, V1.copy(J.eyeR))), eyes);
  }
  function floorBuild() {
    const m = new THREE.ShaderMaterial({ transparent: true, uniforms: { near: { value: 0 }, ahead: { value: 0 }, blow: { value: -1 }, at: { value: 0 }, tint: { value: new THREE.Vector3(0.012, 0.05, 0.13) } },
      vertexShader: "varying vec3 w; void main() { vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
      fragmentShader: `varying vec3 w; uniform float near, ahead, blow, at; uniform vec3 tint;
        float h(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5); }
        float n(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
        vec2 cells(vec2 q) { vec2 i = floor(q), f = fract(q); float a = 9., b = 9., id = 0.;                 // how near the edge between two plates, and which plate
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = g + vec2(h(i + g), h(i + g + 31.7)) - f; float e = length(o); if (e < a) { b = a; a = e; id = h(i + g + 5.3); } else if (e < b) b = e; }
          return vec2(b - a, id); }
        void main() { float near2 = smoothstep(0., .12, blow); float d = length(w.xz * vec2(1., 1.25)); float pool = exp(-d * d / 34.); vec2 under = w.xz - vec2(0., ahead);
          float grain = .75 + .3 * n(w.xz * 1.7) + .2 * n(w.xz * 6.);
          float shade = 1. - near * .85 * exp(-pow(length(under * vec2(.42, .7)), 4.) * .5);
          vec3 c = tint * pool * grain * shade * 1.5 + .0015;
          if (blow > 0.) { float r = length(w.xz - vec2(0., 3.)), front = blow * 17.; c += vec3(.2, .75, .85) * exp(-pow((r - front) * .8, 2.)) * exp(-blow * 3.2) * 1.1 * (.5 + grain);      // the blow runs out over the floor
            // the ground breaks under his fist: stone plates with dark gaps, widest where he struck
            vec2 q = w.xz - vec2(at, 4.7), s = w.xz + (vec2(n(w.xz * .9), n(w.xz * .9 + 7.)) - .5) * 1.5 + (vec2(n(w.xz * 4.), n(w.xz * 4. + 3.)) - .5) * .22;
            float cr = length(q * vec2(.85, 1.)), reach = 13. * (1. - exp(-blow * 4.5)), wide = .05 + .2 * exp(-cr * .42);
            vec2 big = cells(s * .42), small = cells(s * 1.15 + 9.), an = vec2(atan(q.y, q.x) / 6.2832 * 11., 0.); float ray = an.x + (n(q * 1.3) - .5) * 1.3; float star = abs(fract(ray + 11.) - .5) * cr * .55;
            float gap = max(smoothstep(wide, wide * .35, big.x), smoothstep(wide * .75, wide * .2, small.x) * smoothstep(6.5, 2., cr)); gap = max(gap, smoothstep(.07, .02, star) * smoothstep(4.6, 1.5, cr));
            float rim = max(smoothstep(wide * 2.6, wide, big.x), smoothstep(.16, .06, star) * smoothstep(4.6, 1.5, cr)); float open = smoothstep(reach, reach - 2.5, cr), dent = exp(-cr * cr * .5);
            float light = exp(-d * d / 62.) * near2;
            c += vec3(.15, .16, .2) * light * grain * (.55 + .45 * n(w.xz * 13.)) * (.72 + .5 * big.y) * mix(1., shade, .8) * (1. - .45 * dent * open);
            c += vec3(.09, .1, .13) * rim * open * light * (1. - gap);
            c = mix(c, vec3(.0006, .001, .002), gap * open) + vec3(.05, .55, .75) * gap * open * exp(-cr * .5) * (.02 + .55 * exp(-blow * 2.6)); }
          gl_FragColor = vec4(c, 1. - smoothstep(10., 18., d)); }` });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(44, 36), m); o.rotation.x = -Math.PI / 2; o.position.y = FLOOR; o.visible = false; scene.add(o); return o;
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
      const up = shift(part(0, cut, p[0], p[1], swing), 8 * gone + recoil()), low = shift(part(cut, n - 1, p[n * 3 - 3], p[n * 3 - 2], fall), -10 * gone - dropped()); c.up.visible = gone < 1; c.low.visible = gone < 1 && fallT < 0;
      bend(c.up, up); bend(c.low, low); c.end = up.slice(-3);
    }
  }

  /* ---------- the reactor in his chest: a metal ring, ten coils and a white core; it dies with him and lights again ---------- */
  const HEART = [0, 5.77, 1.98];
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
    const o = parts.chest; place(o, reactor.position.set(...HEART)); reactor.quaternion.copy(o.q).multiply(T1.setFromAxisAngle(V1.set(1, 0, 0), -0.38)); reactor.scale.setScalar(o.s * 0.8);
    const pulse = (now * 1.15) % 1, thump = Math.exp(-(((pulse - 0.12) / 0.06) ** 2)) + 0.6 * Math.exp(-(((pulse - 0.36) / 0.07) ** 2)), beat = mix(0.85 + 0.15 * Math.sin(now * 3.2), 0.7 + 0.6 * thump, life.on),      // once he stands the light beats like a heart: twice, and a rest
       power = mix(1, 0.1 + 0.08 * Math.max(0, Math.sin(now * 19)), off) * beat + Math.exp(-since * 7) * 0.6 + said * 0.9;
    reactor.glow.uniforms.col.value.set(0.25 * power, 2.1 * power, 2.6 * power); reactor.core.uniforms.col.value.set(2.4 * power, 3.6 * power, 4 * power); reactor.lamp.intensity = 2.2 * power * (1 - 0.6 * (fall.aim || 0));
    if (fall.aim) { reactor.core.uniforms.col.value.multiplyScalar(1 + 1.2 * fall.aim); reactor.glow.uniforms.col.value.multiplyScalar(1 + 0.8 * fall.aim); }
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
    T1 = qa(); T2 = qa(); V1 = va(); V2 = va(); V3 = va(); ONE = va();
    scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(32, 1, 0.5, 120);
    mat = { uRed: { value: 1 }, uInto: { value: 0 }, uHeart: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Vector3(0.05, 0.85, 0.78) }, uPalm: { value: new THREE.Vector3() }, uShot: { value: new THREE.Vector2() }, uEye: { value: 3 }, uTime: { value: 0 }, uPower: { value: 1 }, uRaise: { value: 0 }, uDown: { value: 0 }, uMouth: { value: 0 }, uMask: { value: 0 } };
    robot = new THREE.SkinnedMesh(geometry(M, M.tris), material(mat)); skeleton(robot); robot.castShadow = robot.receiveShadow = true; scene.add(robot); suitBuild();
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
    back = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), fog); back.position.set(0, 6.6, -9); scene.add(back);
    // the walls he falls past: rows of small lights, so the drop can be felt
    shaft = new THREE.Mesh(new THREE.PlaneGeometry(60, DEEP + 14), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { on: { value: 0 }, fast: { value: 0 } },
      vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec2 p; uniform float on, fast;
        void main() { float row = abs(fract(p.y / 3.4) - .5) * 3.4, a = smoothstep(.05 + fast * .5, 0., abs(row - .4)), x = abs(p.x), post = smoothstep(.06, 0., abs(x - 7.4)) + smoothstep(.05, 0., abs(x - 11.));
          float bar = a * step(7.4, x) * step(x, 11.) * (1. - .55 * fast) + post * .35; float ends = smoothstep(${((DEEP + 14) / 2).toFixed(1)}, ${((DEEP + 14) / 2 - 7).toFixed(1)}, abs(p.y));
          gl_FragColor = vec4(vec3(.05, .62, .66) * bar, bar * on * ends); }` })); shaft.position.set(0, -4 - DEEP / 2, -7.5); shaft.visible = false; scene.add(shaft);
    // cables
    cables = { mat: new THREE.MeshStandardMaterial({ color: 0x030405, roughness: 0.55, metalness: 0.25 }), thin: new THREE.MeshStandardMaterial({ color: 0x8fa6b0, roughness: 0.3, metalness: 0.85, emissive: 0x0a1c20 }) };
    TORN.length = 0; const UP = 24;                                // so many points more, above: small on an upright screen the wires still come from beyond its edge
    // four thin wires, to be cut in turn: left, right, left, right. Top end, lower end, height of the cut
    [[-5.2, -2.9, 9.2], [5.2, 2.9, 9.0], [-3.2, -1.6, 9.5], [3.2, 1.6, 9.3]].forEach(([top, foot, high], order) => {
      const p = [], N = 24, x = Math.sign(top);
      for (let i = -UP; i <= N; i++) { const k = i / N, bow = Math.sin(Math.max(0, k) * Math.PI); p.push(mix(top, foot, k) + 0.4 * x * bow, mix(13.6, 3.2, k), mix(-3.2, -2.4, k) - 0.3 * bow); }
      const c = { pts: p, cut: 0, side: x < 0 ? 1 : -1, order, done: 0, hand: -1 }; while (p[c.cut * 3 + 1] > high) c.cut++;
      c.usual = c.cut; TORN.push(c); split(c, c.cut);
    });
    // two thick wires that are never cut: they run into the shoulders and hold him up
    HOLD.length = 0;
    for (const x of [-1, 1]) {
      const A = [1.7 * x, 13.2, -2.2], B = [0.3 * x, 5.4, -0.7], p = [], N = 24;
      for (let i = -UP; i <= N; i++) { const k = i / N; for (let a = 0; a < 3; a++) p.push(mix(A[a], B[a], k)); }
      const m = tube(p, 0.16); HOLD.push({ m, p, y: 0, side: x, k: -1 }); scene.add(m);
    }
    J = {}; for (const k in M.joints) J[k] = new THREE.Vector3(...M.joints[k]);
    const ix = (n) => M.bones.indexOf(n); parts = { neck: [robot.pose8[ix("neck01")], robot.pose8[ix("neck02")], robot.pose8[ix("neck03")]].filter(Boolean), head: robot.pose8[ix("head")], eyeL: robot.pose8[ix("eyeL")], eyeR: robot.pose8[ix("eyeR")], chest: robot.pose8[["spine01", "spine02", "spine03"].map(ix).find((i) => i >= 0)] };
    torso = M.bones.map((n) => share(n));
    envs = { orange: studio([1, 0.86, 0.68], [1, 0.36, 0.05], [0.25, 0.07, 0.01]), teal: studio([0.9, 0.95, 0.95], [0.1, 0.75, 0.72], [0.02, 0.2, 0.2]), silver: studio([1, 1, 1], [0.72, 0.86, 0.92], [0.06, 0.09, 0.12]), blue: studio([0.6, 0.72, 0.95], [0.14, 0.34, 0.9], [0.3, 0.12, 0.05]) };
    neckBuild(); reactor = reactorBuild(); floor = floorBuild(); smokeBuild(); legsBuild(); composer();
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
      back: sm("uniform sampler2D a, depth; uniform float focus, near, far, veil; void main() { float z = near * far / (far - texture2D(depth, uv0).x * (far - near)); float w = max(veil, smoothstep(focus + 1.3, focus + 3., z)) + .0001; gl_FragColor = vec4(texture2D(a, uv0).rgb * w, w); }", { a: U(null), depth: U(null), focus: U(9), near: U(0.5), far: U(120), veil: U(0) }),
      last: sm("uniform sampler2D a, soft, depth, b0, b1, b2; uniform float focus, near, far, veil;\nuniform vec3 lamp0, lamp1, lamp2; uniform float lampSize; uniform float time, corner, black, warm, show, asp;\n" + film + `vec3 through(vec3 l, float wide) { vec2 d = (uv0 - l.xy) * vec2(asp, 1.); wide *= lampSize; float r = dot(d, d) / (wide * wide); return l.z * (vec3(1.6, 2.6, 3.) * exp(-r * 9.) + vec3(.1, .55, .8) * exp(-r * .9) + vec3(.02, .13, .2) * exp(-r * .09)); }      // a light shining through the smoke
      void main() {
        float z = near * far / (far - texture2D(depth, uv0).x * (far - near));      // how far this point is: what is behind goes soft
        vec4 s = texture2D(soft, uv0); vec3 c = film(mix(texture2D(a, uv0).rgb, s.rgb / max(s.a, .0001), max(veil, smoothstep(focus + 1.3, focus + 6., z))) + through(lamp0, .05) + through(lamp1, .011) + through(lamp2, .011)); vec3 g = texture2D(b0, uv0).rgb * .5 + texture2D(b1, uv0).rgb * .6 + texture2D(b2, uv0).rgb * .75; c = 1. - (1. - c) * (1. - clamp(g, 0., 1.));
        vec2 e = (uv0 - .5) * 2.; c *= 1. - clamp((length(e * vec2(.8, .75)) - .45) * corner, 0., .92);
        c = 1. - (1. - c) * (1. - warm * vec3(.95, .42, .13) * .5 * pow(max(0., 1. - length((uv0 - vec2(.93, .42)) * vec2(1., .8)) / .8), 1.6));
        c *= 1. - black; c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5) - .5) * .022; gl_FragColor = vec4(c * show, 1.); }`, { a: U(null), soft: U(null), depth: U(null), focus: U(9), near: U(0.5), far: U(120), b0: U(null), b1: U(null), b2: U(null), time: U(0), corner: U(1.05), black: U(0), warm: U(0), show: U(1), veil: U(0), lampSize: U(1), lamp0: U(new THREE.Vector3()), lamp1: U(new THREE.Vector3()), lamp2: U(new THREE.Vector3()), asp: U(1), toneMappingExposure: exposure }) };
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
  const hung = () => (fallT < 0 ? 1 : 1 - ramp(fallT, 0, 0.8));      // the orange of the last scroll scene goes out when he falls: after the landing the background is always the same
  function light(t, T, since, w) {
    const WHITE = 0;                                             // the light from the front keeps its colour
    let L = blend(LOOK.far, LOOK.close, ramp(t, T.near, 5.7)); L = blend(L, LOOK.dark, ramp(t, T.cut, T.cut + 0.3)); L = blend(L, LOOK.blue, Math.max(ramp(t, T.blue, T.wake), (fallT >= 0 && fall.last) || 0));
    const set = (l, i, c) => { l.intensity = i; if (c) l.color.setRGB(...orange(c, l === lights.key || l === lights.spot || l === lights.fill ? WHITE : w), THREE.LinearSRGBColorSpace); }, sh = R.shadowMap.enabled ? 0.55 : 0;
    set(lights.key, L[0] * (1 - sh), L[1]); set(lights.spot, L[0] * 6.76 * sh, L[1]); set(lights.right, L[2], L[3]); set(lights.left, L[2], L[3]); set(lights.fill, L[4], L[5]); lights.warm.color.setRGB(1, 0.42, 0.14, THREE.LinearSRGBColorSpace); lights.warm.intensity = L[6] + 26 * ramp(t, T.warm, T.warm + 0.5) * hung();
    lights.fist.intensity = 9 * Math.exp(-since * 8);
    fog.uniforms.col.value.fromArray(Array.from(L[7], (v, i) => mix(v, [0.95, 0.27, 0.012][i], w))); fog.uniforms.amt.value = L[8] * (1.35 + 0.35 * w); fog.uniforms.flare.value = L[9];
  }
  const VIEW = {};                                                // tangents of half the picture's height and width
  function frame(w, h) { const a = w / h; if (a >= 16 / 9) { VIEW.x = 0.51; VIEW.y = 0.51 / a; } else if (a >= 1) { VIEW.y = 0.2867; VIEW.x = 0.2867 * a; } else { VIEW.x = 0.41; VIEW.y = 0.41 / a; } VIEW.tall = a < 1; }
  const SMALL = 0.62;                                             // while he hangs, he and his wires are this much smaller, in the close scenes too, with room around them
  let zoomTo = 1, zoomed = 1, back, shaft;
  function film(t, T, px, py, jolt, now, dt) {
    const s = VIEW.tall ? 0.25 : 1, K = [[T.near, -.35, 7.35, 9.9, -.35, 7.05], [5.7, .9 * s, 7.75, VIEW.tall ? 8.6 : 7.1, .72 * s, 7.45], [7.25, .9 * s, 7.8, VIEW.tall ? 8.4 : 6.9, .72 * s, 7.45], [T.cut + .55, .1, 7.3, 9.7, 0, 7.45], [T.blue, 0, 7.2, 9.4, .1, 7.3], [T.wake + .2, 1 * s, 7.55, VIEW.tall ? 9.2 : 8.2, .85 * s, 7.2], [T.end, .9 * s, 7.5, VIEW.tall ? 9 : 7.9, .8 * s, 7.2]];
    let i = 1; while (i < K.length - 1 && K[i][0] < t) i++; const a = K[i - 1], b = K[i], k = ramp(t, a[0], b[0]), v = a.map((q, j) => mix(q, b[j], k)), close = (9.9 - v[3]) / 3;
    camera.position.set(v[1] + px * 0.42 + Math.sin(now * 71) * jolt * 0.05, v[2] - py * 0.2 + Math.cos(now * 83) * jolt * 0.04, v[3] - jolt * 0.16 - 0.25 * clamp(t / T.near) * (1 - clamp(close)));
    camera.fov = 2 * Math.atan(VIEW.y / mix(SMALL, 1, fallT >= 0 ? ramp(fallT, 0, 0.9) : 0)) / RAD; camera.aspect = VIEW.x / VIEW.y; camera.updateProjectionMatrix(); camera.lookAt(v[4] + px * 0.1, v[5], 0);
    if (fallT >= 0) {                                             // step back and look down, to see him land
      const f = ramp(fallT, 0, 0.9), hit = fallT > HIT ? Math.exp(-(fallT - HIT) * 4.5) : 0, u = fallT - HIT, r = fall.lift || 0, ahead = fall.drop + 10.5 * ramp(fallT, 0.35, 1.25), y = -DEEP + 1.4 * Math.log(1 + Math.exp((DEEP - ahead) / 1.4)), s = fall.side;      // the camera goes ahead of him and waits above the floor, so he is seen coming down
      const far = VIEW.tall ? 1.55 : 1, e = fall.last || 0, low = -fall.drop, o = fall.round || 0, z0 = fall.ahead || 0, floorAt = FLOOR + 9.3, y0 = Math.max(y, floorAt);      // all of him, from one distance: only your own zoom brings you nearer
      V1.set(px * 0.6, y0 - 1.5 - py * 0.3, (42 - 4 * hit) * far + 32 * ramp(fallT, 0.2, 1.05) * (1 - ramp(fallT, 2.5, HIT - 0.04)) / (far * far * far)); V2.set(0, y0 - 2.05, 0);
      // your own zoom: toward his chest and head
      zoomed += ((u > 0 ? zoomTo : 1) - zoomed) * Math.min(1, dt * 7); const near = clamp((1 - zoomed) / 0.7), lift = mix(4.4, 8.3, r); const seen = sky.leave ? sky.seen + 0.12 * Math.min(12, sky.h - sky.seen) : sky.h, upBy = seen * mix(0.6, 0.95, near); V2.y += near * lift + upBy; V1.y += upBy; V1.z += seen * 1.5; V1.y += near * (lift - 0.4); V1.sub(V2).multiplyScalar(zoomed).add(V2);
      camera.position.lerp(V1, f); camera.position.x += Math.sin(now * 67) * hit * 0.42; camera.position.y += Math.cos(now * 79) * hit * 0.7 - 0.14 * (fall.tread || 0); camera.position.x += Math.sin(now * 71) * kick * 0.12 * zoomed; camera.position.y += Math.cos(now * 83) * kick * 0.12 * zoomed;
      camera.lookAt(mix(v[4], V2.x, f), mix(v[5], V2.y, f), V2.z * f); back.position.set(0, mix(6.6 + y, 6.6 + low, Math.max(o, e)), -9 + z0 * Math.max(o, e) - (u > HIDE ? 12 * (1 - ramp(u, ARRIVES - 1.6, ARRIVES + 1.4)) : 0));
    }
    camera.updateMatrixWorld(); putView();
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
  function pose(side, Sr, Er, Wr, W, qHand, palm, out, k, wrist) {
    const bone = (n) => robot.pose8[M.bones.indexOf(n)];
    const S = place(bone("upperarm01." + side), Sr.clone()), L1 = Sr.distanceTo(Er), L2 = Er.distanceTo(Wr), to = W.clone().sub(S), dist = clamp(to.length(), Math.abs(L1 - L2) + 0.05, L1 + L2 - 0.001);
    to.normalize(); W.copy(S).addScaledVector(to, dist);
    const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist); out.addScaledVector(to, -out.dot(to)).normalize();
    const E = S.clone().addScaledVector(to, a).addScaledVector(out, Math.sqrt(Math.max(0, L1 * L1 - a * a)));
    const set = (name, q, from, at) => { const b = bone(name); if (!b) return; b.p.lerp(at.clone().sub(from.clone().applyQuaternion(q)), k); b.q.slerp(q, k); b.s = mix(b.s, 1, k); };
    const face = palm.clone().applyQuaternion(qHand); if (wrist) { const f = W.clone().sub(E).normalize(), flat = wrist.dir.clone().cross(wrist.face).cross(f).normalize(); face.lerp(flat, wrist.k); }      // the forearm turns as the hand does, however the wrist is bent
    const qu = turnTo(Er.clone().sub(Sr), v3([0, 0, 1]), E.clone().sub(S), out.clone().negate()), qf = turnTo(Wr.clone().sub(Er), palm, W.clone().sub(E), face);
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
  // his own hand at rest, in its frame (x to the thumb's side, y along the palm, z out of the palm): how each finger is bent and leans aside before anything moves it
  const frames = {};
  function frameOf(side) {
    if (frames[side]) return frames[side]; const F = M.fold[side].fingers, at = (n, j) => v3(F[n][j][1]), dirOf = (n, j) => at(n, j + 1).sub(at(n, j)).normalize(), y = dirOf(2, 0), z = v3(F[2][0][2]).cross(y).normalize(), x = at(1, 0).sub(at(4, 0)); x.addScaledVector(y, -x.dot(y)).addScaledVector(z, -x.dot(z)).normalize();
    const flex = (v) => Math.atan2(v.dot(z), v.dot(y)) / RAD, rest = F.map((_, n) => { const a = dirOf(n, 0), b = dirOf(n, 1), e = Math.max(0, flex(b) - flex(a)); return { a, b, bent: [flex(a), e, e * 0.6], aside: Math.atan2(a.dot(x), Math.hypot(a.dot(y), a.dot(z))) / RAD }; });
    return (frames[side] = { x, y, z, rest, over: y.clone().cross(x).normalize() });
  }
  // your thumb: each of his three bones points the way yours does
  function thumbTurns(side, dirs) {
    const f = frameOf(side), { a, b } = f.rest[0], q = new THREE.Quaternion(); return dirs.map((d, j) => {
      const want = f.x.clone().multiplyScalar(d.x).addScaledVector(f.y, d.y).addScaledVector(f.z, d.z).normalize(), now = (j ? b : a).clone().applyQuaternion(q), r = new THREE.Quaternion().setFromUnitVectors(now, want), deg = 2 * Math.acos(clamp(Math.abs(r.w))) / RAD, most = [50, 60, 75][j]; if (deg > most) r.copy(new THREE.Quaternion().slerp(r, most / deg));
      const own = q.clone().invert().multiply(r).multiply(q); q.premultiply(r); return own; });
  }
  function curlFinger(finger, degs, more) {                          // each joint turns toward the palm, the ones after ride along; more: what else each joint turns
    const q = new THREE.Quaternion(), t = new THREE.Vector3();
    finger.forEach(([name, head, axis], j) => {
      const r = new THREE.Quaternion().setFromAxisAngle(V1.fromArray(axis), degs[j] * RAD), c = v3(head); if (more && more[j]) r.premultiply(more[j]);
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
  // the hands go after the mouse: the hand moves whole, the forearm less and less toward the elbow
  function follow(o) {
    const back = T1.copy(robot.quaternion).invert(), move = new THREE.Vector3(o.lookX * 0.45, -o.lookY * 0.3, 0).applyQuaternion(camera.quaternion).applyQuaternion(back);
    // the hand on the right of the screen goes to the mouse itself, until he falls
    const go = fallT < 0 && o.mouse ? 1 : 0; chase += (go - chase) * (1 - Math.exp(-o.dt * (go ? 4 : 6))); if (chase < 0.002) chase = 0;
    for (const side of ["R", "L"]) reach(side, move.clone().multiplyScalar(side === "R" ? 1 - menace : (1 - 0.7 * armUp) * (1 - chase)));
    if (!chase) { trail.set(0, 0, 0); return; }
    if (go) {
      robot.updateMatrixWorld(true); const c = place(robot.pose8[M.bones.indexOf("wrist.L")], v3(M.fold.L.palm)).applyMatrix4(robot.matrixWorld).applyMatrix4(camera.matrixWorldInverse), deep = -c.z;
      const s = c.clone().applyMatrix4(camera.projectionMatrix), x0 = s.x / 2 + 0.5, y0 = 0.5 - s.y / 2, y = clamp(o.mouse.y, 0.16, 0.86);
      // left of this line it only leans over a little, so his face stays free; lower down there is more room
      const line = 0.68, x = o.mouse.x > line ? Math.min(o.mouse.x, 0.95) : line - (line - o.mouse.x) * mix(0.08, mix(0.4, 0.08, armUp), ramp(y, 0.5, 0.8));
      const k = 2 * deep; trail.lerp(V2.set((x - x0) * k / camera.projectionMatrix.elements[0], -(y - y0) * k / camera.projectionMatrix.elements[5], 0), 1 - Math.exp(-o.dt * 9));
    }
    const to = trail.clone().multiplyScalar(chase).applyQuaternion(camera.quaternion).applyQuaternion(back); reach("L", to.multiplyScalar(1 / robot.scale.x));
  }
  let chase = 0; const trail = new THREE.Vector3();                 // how much that hand is with the mouse, and how far it has gone
  const mirror = (side, a) => v3([side === "L" ? a[0] : -a[0], a[1], a[2]]);
  // move the hand as it is, fingers and all, and let the arm go after it
  function reach(side, move) {
    const bone = (n) => robot.pose8[M.bones.indexOf(n + "." + side)], [Sr, Er, Wr] = ["shoulder", "elbow", "wrist"].map((n) => mirror(side, M.joints[n])), upper = bone("upperarm01"), fore = bone("lowerarm01"), hand = bone("wrist");
    const S = place(upper, Sr.clone()), E = place(upper, Er.clone()), W0 = place(hand, Wr.clone()), W = W0.clone().add(move), L1 = Sr.distanceTo(Er), L2 = Er.distanceTo(Wr), to = W.clone().sub(S), dist = clamp(to.length(), 0.6, L1 + L2 - 0.01);
    const out = E.sub(S); to.normalize(); W.copy(S).addScaledVector(to, dist); out.addScaledVector(to, -out.dot(to)).normalize();
    const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist), E2 = S.clone().addScaledVector(to, a).addScaledVector(out, Math.sqrt(Math.max(0, L1 * L1 - a * a)));
    const swing = (o, from, a1, b1, rest) => { o.q.premultiply(T2.setFromUnitVectors(V1.copy(a1).normalize(), V2.copy(b1).normalize())); o.p.copy(from).sub(rest.clone().applyQuaternion(o.q)); };
    const E1 = place(upper, Er.clone()); swing(upper, S, E1.clone().sub(S), E2.clone().sub(S), Sr); swing(fore, E2, W0.clone().sub(E1), W.clone().sub(E2), Er);
    const shift = W.sub(W0), hands = new RegExp("^(wrist|metacarpal|finger).*\\." + side + "$"); M.bones.forEach((n, i) => { if (hands.test(n)) robot.pose8[i].p.add(shift); });
  }
  // the stored movement was made for longer, bare arms: put his palms where they were, with the armour's own arms
  function refit() {
    for (const side of ["L", "R"]) {
      const bone = (n) => robot.pose8[M.bones.indexOf(n + "." + side)], was = M.was, hand = bone("wrist"), at0 = place(hand, mirror(side, was.joints.palm)), E0 = place(bone("lowerarm01"), mirror(side, was.joints.elbow));
      const fingers = M.fold[side].fingers, mid = v3(fingers[2][1][1]).sub(v3(fingers[2][0][1])).normalize(), palm = v3(fingers[2][0][2]).cross(mid).normalize();
      const qh = turnTo(mid, palm, v3(was.mid[side]).applyQuaternion(hand.q), v3(was.palm[side]).applyQuaternion(hand.q)), [Sr, Er, Wr, Pr] = ["shoulder", "elbow", "wrist", "palm"].map((n) => mirror(side, M.joints[n]));
      const upper = bone("upperarm01"); upper.p.copy(parts.chest.p); upper.q.copy(parts.chest.q); upper.s = 1;
      const S = place(upper, Sr.clone()), W = at0.sub(Pr.sub(Wr).applyQuaternion(qh)); pose(side, Sr, Er, Wr, W, qh, palm, E0.sub(S.lerp(W, 0.5)), 1);
    }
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
  function pose8At(t, near) { stored(t, near); refit(); }
  function stored(t, near) {
    const k = ramp(t, 3.9, near);
    if (k >= 1) return sample(robot, t * FPS, 0, M.frames - 1);
    if (k <= 0) return sample(robot, 0, 0, M.frames - 1);
    sample(robot, 0, 0, M.frames - 1); robot.pose8.forEach((o, i) => { const h = still[i] || (still[i] = { p: o.p.clone(), q: o.q.clone() }); h.p.copy(o.p); h.q.copy(o.q); h.s = o.s; });
    sample(robot, t * FPS, 0, M.frames - 1); robot.pose8.forEach((o, i) => { const h = still[i]; o.p.lerpVectors(h.p, o.p, k); o.q.slerp(h.q, 1 - k); o.s = mix(h.s, o.s, k); });
  }

  const V1White = { r: 0.8, g: 0.8, b: 0.8 };
  let ex = 0, ey = 0;
  function draw(o) {
    const { t, T, now, dt, since, hard } = o, lookX = clamp(o.lookX - carried.x * 2, -1, 1), lookY = clamp(o.lookY - carried.y * 2, -1, 1), jolt = Math.exp(-since * 9) * hard;
    frame(o.w, o.h); fallStep(now, o.dt); film(t, T, o.px, o.py, jolt, now, o.dt); light(t, T, since, o.warm);
    // the stored movement, then breath, a hanging head, and the mouse
    pose8At(t, T.near);
    const b = blow(o.punch); b.down -= 0.055 * life.breath; b.bow -= 0.016 * life.breath; work(b); punch(o.punch); fold("R", o.foldR, clamp(menace * 1.6)); fold("L", o.foldL);
    const free0 = 1 - (fallT >= 0 ? fall.limp : 0), hang = ramp(t, T.cut + 0.15, T.cut + 0.85) * (1 - ramp(t, T.wake, T.word + 0.1)) * free0,      // once he falls his head never hangs
      tired = Math.max(hang, clamp((t - 3.75) / 0.6) * (1 - ramp(t, T.near, 5.4))), free1 = 1 - 0.55 * tired;
    const alive = 1 - fall.limp * (1 - (fall.rise || 0)), yaw = lookX * 30 * free1 * alive * (1 - me.on) * RAD - (fall.twist || 0) * fall.side - b.turn * 0.5 + life.yaw + me.on * me.look, lift = ramp(t, T.wake + 0.1, T.wake + 1.05), bow = life.nod - life.breath * 0.012 + me.on * (me.nod - me.bow) + (lookY * 15 * (1 - me.on) * free1 * (1 - 0.6 * lift) * (1 - 0.8 * menace) - 13 * lift + hang * 36 + 10 * menace + Math.sin(now * 1.1) * 0.7) * RAD * (1 - 0.7 * fall.limp) + b.whip * (1 - 0.6 * menace) + (fall.bow || 0) * RAD + said * 1.6 * RAD, tilt = me.on * (me.tilt - me.lean) - life.side * 0.018 - lookX * 3 * alive * (1 - me.on) * RAD + b.hit * 6 * RAD + (4 * lift - 4 * menace) * RAD - (22 * fall.side * fall.slump + 9 * lean) * RAD - 0.9 * (fall.roll || 0) * fall.side;      // he holds his head level, however the body leans
    const q = (k) => T1.setFromAxisAngle(V1.set(0, 1, 0), yaw * k).multiply(T2.setFromAxisAngle(V1.set(1, 0, 0), bow * k)).multiply(T2.setFromAxisAngle(V1.set(0, 0, 1), tilt * k)).clone();
    const { neck, head, eyeL, eyeR } = parts, top = [head, eyeL, eyeR], base = place(neck[0], V2.copy(J.neck)).clone();
    neck.forEach((n, i) => turnAbout([n], base, q(0.1 * (i + 1)))); turnAbout(top, base, q(0.3)); turnAbout(top, place(head, V2.copy(J.head)).clone(), q(0.7));
    ex += (lookX - ex) * Math.min(1, dt * 14); ey += (lookY - ey) * Math.min(1, dt * 14);                      // the eyes are quicker than the head
    for (const e of ["eyeL", "eyeR"]) turnAbout([parts[e]], place(parts[e], V2.copy(J[e])).clone(), T1.setFromAxisAngle(V1.set(0, 1, 0), clamp(o.toX - ex * 0.4, -0.8, 0.8) * 0.62).multiply(T2.setFromAxisAngle(V1.set(1, 0, 0), clamp(o.toY - ey * 0.4, -0.8, 0.8) * 0.34 - 0.17 * menace)).clone());
    raise(t, T, now, o); follow(o); settle(robot); scene.environment = fallT > HIT * 0.6 ? (fall.last > 0.5 ? envs.blue : envs.silver) : o.warm > 0.5 ? envs.orange : t > T.cut + 0.15 ? envs.blue : envs.teal; scene.environmentIntensity = mix(0.75, 0.3, ramp(t, T.cut, T.blue) * (1 - ramp(t, T.blue, T.wake))); if (fall.last) scene.environmentIntensity *= Math.abs(1 - 2 * fall.last) * mix(1, 0.75, fall.last); robot.position.y = Math.sin(now * 1.7) * 0.012 - 0.75 * ramp(t, T.cut + 0.1, T.blue - 0.2) * (1 - ramp(t, T.wake - 0.3, T.word)); robot.rotation.x = 0.07 * hang; robot.rotation.y = Math.sin(now * 0.5) * 0.006; robot.rotation.z = 0; robot.position.x = robot.position.z = 0; bodyFall(); legsMove(); armStep(o.dt); if (fall.limp > 0) { limpArms(now); settle(robot); }
    floor.visible = fallT >= 0; mat.uDown.value = fall.limp; floor.material.uniforms.near.value = fallT >= 0 ? Math.max(ramp(fall.drop, 1.5, DROP), 0.9 * ramp(fallT, HIT, HIT + 0.1)) : 0; floor.material.uniforms.ahead.value = fall.walk ? fall.ahead - 1.41 : 1.2 + (fall.ahead || 0) * 0.4; floor.material.uniforms.at.value = -fall.side * UP[0][16]; floor.material.uniforms.blow.value = fallT >= 0 ? fallT - HIT : -1;
    if (fallT >= 0) for (const l of [lights.left, lights.right, lights.fill]) { l.color.lerp(V1White, 0.75 * fall.limp * (1 - (fall.last || 0))); l.intensity *= (1 + 0.9 * fall.limp * (1 - (fall.last || 0))) * (1 - 0.5 * (fall.aim || 0)); }      // clean light, so the silver reads as silver
    shaft.visible = fallT >= 0; shaft.material.uniforms.on.value = 0.75 * fall.limp * (1 - (fall.round || 0)) * (1 - 0.8 * ramp(fallT, HIT, HIT + 0.8)); shaft.material.uniforms.fast.value = fall.u < 0 ? clamp(fallT / HIT) : 0;
    const down = fallT >= 0 ? Math.min(fall.drop, DEEP) + Math.max(0, fall.drop - DEEP) * 0.85 : 0; for (const k in lights) { const l = lights[k]; if (!l || !l.position) continue; if (l.userData.y === undefined) l.userData.y = l.position.y; l.position.y = l.userData.y - down; }
    if (lights.spot) { lights.spot.target.position.y = 7 - (fallT >= 0 ? fall.drop : 0); lights.spot.target.updateMatrixWorld(); }
    const off = Math.max(ramp(t, T.cut, T.cut + 0.12) * (1 - ramp(t, T.wake + 0.35, T.wake + 0.6)) * free0, fall.dead * (fall.dead < 1 ? 0.75 + 0.25 * Math.sign(Math.sin(now * 37)) : 1)); mat.uEye.value = mix(3 + 9 * Math.exp(-since * 8), 0, Math.max(off, life.blink)); mat.uPower.value = 1 - 0.85 * off;
    said += ((o.voice || 0) - said) * Math.min(1, dt * 22); mat.uMouth.value = said > 0.01 ? said : 0;      // his mouth, and the light in his chest, go with his voice
    neckMove(); reactorMove(now, off, since); robot.updateMatrixWorld(true); maskMove(o.dt); tear(t, o.dt); hold(robot.position.y);
    const W = Math.round(o.w * quality), H = Math.round(o.h * quality); targets(W, H);
    mat.uTime.value = now; mat.uPalm.value.set(mix(0.05, 1.5, o.warm), mix(0.85, 0.42, o.warm), mix(0.78, 0.03, o.warm)); if (fall.aim) { const g = fall.aim * (0.92 + 0.08 * Math.sin(now * 9)); mat.uPalm.value.lerp(V1.set(0.12, 1.9, 5.5), g); }
    smokeMove(); muzzleMove(); jetsMove(now);     // the palm lamps turn orange with the light
    R.setRenderTarget(post.main); R.render(scene, camera);
    const { bright, blur, back, last } = post, focus = camera.position.distanceTo(V1.set(0, 7.9 - (fallT >= 0 ? fall.drop : 0), 1 + (fallT >= 0 && fall.ahead || 0)));
    back.uniforms.a.value = post.main.texture; back.uniforms.depth.value = post.main.depthTexture; back.uniforms.focus.value = focus; back.uniforms.veil.value = fallT >= 0 ? veil : 0; pass(back, post.dof);
    blur.uniforms.a.value = post.dof.texture; blur.uniforms.d.value.set(2 / W, 0); pass(blur, post.dof2); blur.uniforms.a.value = post.dof2.texture; blur.uniforms.d.value.set(0, 2 / H); pass(blur, post.dof);
    blur.uniforms.a.value = post.dof.texture; blur.uniforms.d.value.set(3 / W, 0); pass(blur, post.dof2); blur.uniforms.a.value = post.dof2.texture; blur.uniforms.d.value.set(0, 3 / H); pass(blur, post.dof);
    last.uniforms.soft.value = post.dof.texture; last.uniforms.depth.value = post.main.depthTexture; last.uniforms.focus.value = focus; bright.uniforms.a.value = post.main.texture; pass(bright, post.t0);
    for (let i = 0; i < 3; i++) { const a = post["t" + i], b = post["s" + i]; if (i) { blur.uniforms.a.value = post["t" + (i - 1)].texture; blur.uniforms.d.value.set(0.5 / a.width, 0); pass(blur, a); }
      for (let k = 0; k < 2; k++) { blur.uniforms.a.value = a.texture; blur.uniforms.d.value.set((1 + k) / a.width, 0); pass(blur, b); blur.uniforms.a.value = b.texture; blur.uniforms.d.value.set(0, (1 + k) / a.height); pass(blur, a); } last.uniforms["b" + i].value = a.texture; }
    const f = clamp((t - T.cut + 0.12) / 0.75), u = last.uniforms; u.a.value = post.main.texture; u.time.value = now % 10; u.show.value = o.show; u.veil.value = fallT >= 0 ? veil : 0; u.black.value = f > 0 && f < 1 ? Math.max(0, (1 - f) * (0.55 + 0.45 * Math.sin(f * 47)) * 0.85) : 0; u.warm.value = ramp(t, T.warm, T.warm + 0.5) * hung(); u.corner.value = mix(1.05, 0.7, ramp(t, T.near, 5.7));
    pass(last, null); tune(o.real);
  }
  // the palm loads up and flashes, and lights him
  // the white-blue flames under his palms and feet while he turns over in the air
  let flames = null;
  function jets() { return flames && fallT >= 0 && fall.jets > 0.05 ? flames.filter((m) => m.visible).map((m) => m.userData.end) : []; }
  function jetsMove(now) {
    if (!flames) flames = [0, 1, 2, 3].map((i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { on: { value: 0 }, time: { value: 0 }, warm: { value: 0 } },
      vertexShader: "varying vec2 p; void main() { p = vec2(position.x * 2., .5 - position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: "varying vec2 p; uniform float on, time, warm; void main() { float y = clamp(p.y, 0., 1.), wide = mix(.2, .8, sqrt(y)), x = abs(p.x) / wide, len = 1. - y, f = .85 + .15 * sin(time * 95. + p.y * 26.); float core = exp(-x * x * 14.) * exp(-p.y * 4.2), body = exp(-x * x * 5.) * exp(-p.y * 2.6) * len, haze = exp(-x * x * 2.) * len * len * .16; float edge = (1. - smoothstep(.75, 1., abs(p.x))) * smoothstep(0., .02, p.y); vec3 c = (mix(vec3(3.4, 3.6, 3.8), vec3(3.6, 2.7, .9), warm) * core * smoothstep(0., .5, len) + mix(vec3(.5, 1.1, 2.1), vec3(2.3, 1.15, .12), warm) * body + mix(vec3(.3, .5, .8), vec3(.8, .4, .05), warm) * haze) * on * f * edge; if (max(c.r, c.b) < .09) discard; gl_FragColor = vec4(c, 1.); }" }));
      m.frustumCulled = m.matrixAutoUpdate = m.visible = false; m.userData.end = v3([0, 0, 0]); scene.add(m); return m; });
    const w = fallT >= 0 ? fall.jets : 0; flames.forEach((m, i) => {
      const w = (fallT >= 0 ? fall.jets : 0) * (sky.t >= 0 ? sky.j[i] : 1); m.visible = w > 0.02 && !(sky.t >= 0 && sky.stand >= 0); if (!m.visible) return; const hot = sky.t >= 0 ? 0 : fall.fire || 0; m.material.depthWrite = sky.power > 0.03 || hot > 0.3;      // close to you they are in focus
      const hand = i < 2, side = i % 2 ? "R" : "L", from = va(), dir = va();
      if (hand) { const o = robot.pose8[M.bones.indexOf("wrist." + side)], F = M.fold[side], F2 = F.fingers[2], along = v3(F2[1][1]).sub(v3(F2[0][1])).normalize(), P = v3(F2[0][2]).cross(along).normalize(); from.copy(place(o, v3(F.palm))).applyMatrix4(robot.matrixWorld); dir.copy(P).applyQuaternion(o.q).transformDirection(robot.matrixWorld); }
      else { const g = legs[side]; from.set(0, -M.legs.ankle * 0.8, 0.3).applyQuaternion(g.foot.quaternion).add(g.foot.position); dir.set(0, -1, 0).applyQuaternion(g.foot.quaternion); if (sky.t >= 0) dir.lerp(V2.set(0, -1, 0), 0.8).normalize(); }
      const full = (hand ? 4.2 : 5.6) * (0.55 + 0.45 * w) * (1 - (hand ? 0.45 : 0.35) * hot), room = dir.y < -0.05 && fallT > HIT ? (from.y - FLOOR - 0.06) / -dir.y : 99, long = Math.min(full, room), wide = (hand ? 1.7 : 2.1) * (1 + 0.35 * (1 - long / full)); if (long < 0.3) { m.visible = false; return; }      // nothing burns below the floor
      const y = dir.clone().negate(), z = camera.position.clone().sub(from); z.addScaledVector(y, -z.dot(y)).normalize(); const x = y.clone().cross(z);
      m.userData.end.copy(from).addScaledVector(dir, long * 0.75); m.matrix.makeBasis(x.multiplyScalar(wide), y.multiplyScalar(long), z).setPosition(from.addScaledVector(dir, long / 2)); m.matrixWorldNeedsUpdate = true; m.material.uniforms.on.value = w * (1 - 0.15 * hot); m.material.uniforms.warm.value = sky.t < 0 && fallT < HIT ? 1 : 0; m.material.uniforms.time.value = now;
    });
    if (sky.power > 0.03 && lights.fist) { const l = lights.fist; l.userData.tint = l.userData.tint || l.color.clone(); l.color.setRGB(0.5, 0.72, 1); l.position.set(robot.position.x, FLOOR + 1.6, 6.5); l.intensity = 14 * sky.power * (sky.t >= 0 ? (sky.j[2] + sky.j[3]) / 2 : 1) * (0.85 + 0.15 * Math.sin(now * 60)) / (1 + 0.25 * sky.h); }      // their light on the floor
    else if (lights.fist.userData.tint) lights.fist.color.copy(lights.fist.userData.tint);
    { const p = w * (sky.t >= 0 ? Math.max(sky.j[0], sky.j[1]) : 1); if (p) mat.uPalm.value.lerp(fallT < HIT ? V1.set(6, 3.8, 0.9) : V1.set(3.5, 5, 8), Math.min(1, p)); }
  }
  function muzzleMove() {
    const l = lights.fist; if (!l.userData.home) l.userData.home = l.position.clone(); if (fallT < 0) { l.position.x = l.userData.home.x; l.position.z = l.userData.home.z; }
    { const g = Math.max(gun, other); if (g > 0 && !(fall.aim > g)) mat.uPalm.value.lerp(V1.set(0.12, 1.9, 5.5), g); }
    let most = 0; mat.uShot.value.set(0, 0);
    for (const a of arms) {
      if (a.shot < 0 && !beam.on && beam.k <= 0) continue; const S = a.s > 0 ? "L" : "R"; a.p = place(robot.pose8[M.bones.indexOf("wrist." + S)], v3(M.fold[S].palm)).applyMatrix4(robot.matrixWorld);
      const load = a.shot >= 0 ? (a.shot < FIRE ? ramp(a.shot, 0, FIRE) : 0) : beam.on ? clamp(beam.s / CHARGE) : beam.k, bright = 10 * load + 60 * a.kick; mat.uShot.value[a.s > 0 ? "x" : "y"] = load * 0.6 + a.kick * 2.4;
      if (bright > most) { most = bright; l.position.copy(a.p); l.position.z += 0.7; l.intensity = bright; }
    }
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
    M = await unpack(); await picture(); build(); if (R.compileAsync) await R.compileAsync(scene, camera).catch(() => {}); maskBuild().catch((e) => console.warn(e)); return true;
  }
  const feet = () => (heart() && legs ? [legs.L, legs.R].map((g) => { const p = g.foot.position, a = at(p.x, p.y, p.z); return { x: a[0], y: a[1], at: [p.x, p.y, p.z] }; }) : []);
  return { SMALL, start, draw, at, heart, face, feet, hover, leave, grab, carry, placed: () => ({ x: carried.tx, y: carried.ty, k: carried.tk, h: carried.h, held: carried.held }), sky: () => sky, paint, change, copy, fire, lift, shooting, stream, streaming, palms, fist, slash, mend, fallen: () => fallT, landsAt: HIT, risesAt: RISE, upAt: HIT + 7.4 + HOLDS, jets, turning: () => (fallT < HIT ? fall.fire || 0 : 0), landing: () => [-fall.side * UP[0][16], FLOOR, UP[0][17]], zoom: (d) => { zoomTo = clamp(zoomTo * Math.exp(d), 0.24, 1.4); }, suitsAt: HIT + HIDE, lampAt: HIT + HIDE + 0.25, eyesAt: HIT + WALK + 0.2, floorY: FLOOR, steps: () => (fallT >= 0 && fall.steps) || 0, held, view: VIEW, frame, cuts: () => TORN.filter((c) => c.k > 0 && c.k < 0.9).map((c) => ({ i: c.order, age: c.k, at: at(...c.pts.slice(c.cut * 3, c.cut * 3 + 3)) })).concat(HOLD.filter((h) => h.k > 0 && h.k < 0.9).map((h) => ({ i: h.side < 0 ? 4 : 5, age: h.k, at: at(...h.from.slice(-3)) }))), wiresLeft: () => TORN.length + HOLD.length - cutCount - HOLD.filter((h) => h.k >= 0).length, cutCount: () => cutCount + HOLD.filter((h) => h.k >= 0).length, info: () => ({ quality, shadow: R.shadowMap.enabled, ...R.info.render }) };
})();
