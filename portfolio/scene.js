import * as THREE from './vendor/three.bundle.min.js';
import { person } from './person.js';
import { car } from './car.js';

const BAY = 7, HALL_END = -238, LAST_GATE = -264;
const LED = new THREE.Color(1, 0.62, 0.3), sunDay = new THREE.Color(0xfff1dc), sunLow = new THREE.Color(0xff9a55);
const skyDay = new THREE.Color(0xffffff), skyNight = new THREE.Color(0x7f9cff);

// The mood of the world along the walk (z in metres): fog/horizon, sky top, clouds, floor and lights.
const moods = [
  // z      fog       top       cloud     floor     hemi  sun  env   led  stars
  [20,   0xa3b1c0, 0x2b4560, 0x9fb0c2, 0x8f979f, 0.25, 1.5, 0.62, 1.7, 0],
  [-6,   0xd3d9df, 0x6f8aa6, 0xe9edf1, 0xaeb0b1, 0.45, 2.7, 0.66, 1.35, 0],
  [-104, 0xdcdfe2, 0x7f9ab6, 0xf4f5f6, 0xb4b4b3, 0.45, 2.8, 0.68, 1.35, 0],
  [-138, 0xe3a67c, 0x5a6288, 0xffb98e, 0xa89a90, 0.25, 4.2, 0.42, 1.6, 0],
  [-166, 0x10172f, 0x0a1130, 0x3a3049, 0x6d7078, 0.50, 0.0, 0.10, 1.9, 0.5],
  [-250, 0x0a1026, 0x040818, 0x101a3c, 0x666a74, 0.50, 0.5, 0.10, 2.0, 1],
].map(([z, fog, top, cloud, floor, ...n]) => ({ z, c: [fog, top, cloud, floor].map(h => new THREE.Color(h)), n }));

const noise = `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a*noise(p); p = p*2.03 + 7.1; a *= .5; } return s; }`;

export async function start(content, calm) {
  const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('scene'), powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 26, 170);
  renderer.shadowMap.enabled = true;
  const file = path => new URL(path, import.meta.url).href;
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x7d8799, 1), sun = new THREE.DirectionalLight(0xfff0dd, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: 1, far: 60 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 3;
  scene.add(hemi, sun, sun.target);
  const glow = [0, 1].map(() => { const l = new THREE.PointLight(0xffb066, 0, 16, 1.6); scene.add(l); return l; }); // light from the nearest arches

  const fonts = Promise.all(['500', '700', '900'].map(w => document.fonts.load(`${w} 40px Figtree`)));
  const tile = async (name, colour) => {
    const t = await new THREE.TextureLoader().loadAsync(file(`textures/${name}.webp`));
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const env = name => new THREE.EXRLoader().loadAsync(file(`env/${name}.exr`)).then(t => { t.mapping = THREE.EquirectangularReflectionMapping; return t; });
  const [outlines, concrete, concreteN, surroundings, ride, me] = await Promise.all([
    fetch(file('fonts/figtree-black.json')).then(r => r.json()), tile('concrete'), tile('concrete-normal'), env('day'), fonts.then(() => car(content.name.toUpperCase(), String(content.raceNumber ?? 7))), person(), fonts]);
  scene.environment = surroundings;

  // Helpers
  const std = (color, roughness = 0.4, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const many = (geo, mat, spots) => {
    const m = new THREE.InstancedMesh(geo, mat, spots.length), o = new THREE.Object3D();
    spots.forEach(([x, y, z, s = 1], i) => { o.position.set(x, y, z); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.frustumCulled = false;
    m.castShadow = m.receiveShadow = !mat.isMeshBasicMaterial;
    scene.add(m);
    return m;
  };
  const paint = (w, h, draw) => {
    const el = document.createElement('canvas');
    el.width = w; el.height = h;
    draw(el.getContext('2d'));
    const map = new THREE.CanvasTexture(el);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  };

  // Concrete mapped from world position, so every block shows a different patch
  const cast = (color, size, rough = 1, bump = 1) => {
    const m = std(color, rough);
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uCon: { value: concrete }, uConN: { value: concreteN } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vFace;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 at = vec4(position, 1.); vec3 face = normal;
        #ifdef USE_INSTANCING
          at = instanceMatrix * at; face = mat3(instanceMatrix) * face;
        #endif
        vAt = (modelMatrix * at).xyz; vFace = mat3(modelMatrix) * face;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uCon, uConN; varying vec3 vAt, vFace; vec2 conUv; vec3 conAxis;')
        .replace('#include <map_fragment>', `conAxis = abs(normalize(vFace));
          conUv = (conAxis.y > max(conAxis.x, conAxis.z) ? vAt.xz : conAxis.x > conAxis.z ? vAt.zy : vAt.xy) / float(${size});
          vec4 con = texture2D(uCon, conUv); float broad = texture2D(uCon, conUv * .23 + .4).r;
          diffuseColor.rgb *= pow(con.r / .8, 1.6) * mix(.82, 1.14, smoothstep(.62, .95, broad));
          diffuseColor.rgb *= 1. - .30 * exp(-max(vAt.y, 0.) * 3.5);`) // grime towards the ground
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * con.g * 1.25, .12, 1.);')
        .replace('#include <normal_fragment_maps>', `vec3 cn = texture2D(uConN, conUv).xyz * 2. - 1.;
          vec3 cw = conAxis.y > max(conAxis.x, conAxis.z) ? vec3(cn.x, 0., cn.y) : conAxis.x > conAxis.z ? vec3(0., cn.y, cn.x) : vec3(cn.x, cn.y, 0.);
          normal = normalize(normal + (viewMatrix * vec4(cw, 0.)).xyz * float(${bump}));`);
    };
    m.customProgramCacheKey = () => `cast${size}/${bump}`;
    return m;
  };

  // ---------- Sky ----------
  const skyU = { uFog: { value: scene.fog.color }, uTop: { value: new THREE.Color() }, uCloud: { value: new THREE.Color() }, uStars: { value: 0 }, uTime: { value: 0 } };
  const sky = add(new THREE.SphereGeometry(10, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: skyU,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = vec4(p.xy, p.w * .99999, p.w); }',
    fragmentShader: `uniform vec3 uFog, uTop, uCloud; uniform float uStars, uTime; varying vec3 vDir; ${noise}
      void main(){ vec3 d = normalize(vDir); float h = max(d.y, 0.);
        vec3 col = mix(uFog, uTop, smoothstep(.0, .42, h));
        vec2 p = d.xz / (h + .16) * 1.1 + vec2(uTime * .012, 0.);
        float c = fbm(p + fbm(p * 1.7) * .9);
        col = mix(col, uCloud, smoothstep(.45, .78, c) * smoothstep(.04, .3, h) * .85);
        col *= 1. - .28 * smoothstep(.55, .3, c) * smoothstep(.05, .4, h);
        vec2 g = vec2(atan(d.z, d.x) * 60., d.y * 70.); vec2 id = floor(g);
        float r = hash(id), s = smoothstep(.16, .0, length(fract(g) - .5 - (vec2(hash(id + 3.), hash(id + 9.)) - .5) * .6));
        col += uStars * step(.93, r) * s * (.6 + .6 * sin(uTime * 2. + r * 90.)) * smoothstep(.02, .2, h);
        gl_FragColor = vec4(col, 1.); }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = 10; // after the solid objects, so hidden sky costs nothing

  // ---------- Polished concrete floor: lit and shadowed like everything else, plus a real reflection ----------
  const floor = new THREE.Reflector(new THREE.PlaneGeometry(420, 460), { textureWidth: 512, textureHeight: 512, clipBias: 0.002, multisample: 0 });
  const mirrorU = floor.material.uniforms, floorMat = std(0xffffff, 1);
  floorMat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tMirror: mirrorU.tDiffuse, uMirror: mirrorU.textureMatrix, uCon: { value: concrete }, uConN: { value: concreteN } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uMirror; varying vec4 vMir; varying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMir = uMirror * vec4(position, 1.); vAt = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tMirror, uCon, uConN; varying vec4 vMir; varying vec3 vAt; float conRough, seam;')
      .replace('#include <map_fragment>', `
        vec2 slab = vAt.xz / vec2(3.2, 3.5) + vec2(.5, 0.), id = floor(slab); float dist = length(vViewPosition);
        vec2 turn = fract(sin(vec2(dot(id, vec2(12.9, 78.2)), dot(id, vec2(39.3, 11.1)))) * 437.5);
        vec2 cu = vAt.xz / 2.6 + turn; vec4 con = texture2D(uCon, cu, -.5); float broad = texture2D(uCon, vAt.xz / 13.).r;
        vec2 edge = .5 - abs(fract(slab) - .5); seam = 1. - smoothstep(.0015, .004 + dist * .0005, min(edge.x, edge.y));
        conRough = clamp(con.g * .8 + (broad - .8) * 1.5, .15, 1.);
        diffuseColor.rgb *= pow(con.r / .8, 1.5) * mix(.86, 1.1, smoothstep(.6, .95, broad)) * (.95 + .1 * turn.x) * (1. - .6 * seam * smoothstep(70., 12., dist));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = .35 + .5 * conRough;')
      .replace('#include <normal_fragment_maps>', 'vec3 cn = texture2D(uConN, cu).xyz * 2. - 1.; normal = normalize(normal + (viewMatrix * vec4(cn.x, 0., cn.y, 0.)).xyz * .35);')
      .replace('#include <opaque_fragment>', `
        vec2 mu = vMir.xy / vMir.w + cn.xy * .012 * smoothstep(40., 4., dist); vec3 refl = vec3(0.); float sum = 0.;
        float jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) - .5;
        for (int i = -4; i <= 4; i++) { float f = float(i) + jit, w = exp(-f * f * .1);
          refl += w * texture2D(tMirror, mu + vec2((mod(float(i), 2.) - .5) * .002, f * .0042) * (.25 + 1.5 * conRough)).rgb; sum += w; }
        float fres = mix(.10, .72, pow(1. - saturate(dot(normalize(vViewPosition), normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz))), 3.2)) * (1.15 - .75 * conRough) * (1. - .8 * seam);
        outgoingLight = mix(outgoingLight, refl / sum, clamp(fres, 0., 1.));
        #include <opaque_fragment>`);
  };
  floor.material = floorMat;
  floor.receiveShadow = true;
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -120;
  scene.add(floor);

  // ---------- Arches ----------
  const archShape = (half, height, r, thick) => {
    const s = new THREE.Shape(), a = half + thick, R = r + thick, H = height + thick;
    s.moveTo(-a, 0); s.lineTo(-a, H - R); s.absarc(-a + R, H - R, R, Math.PI, Math.PI / 2, true);
    s.lineTo(a - R, H); s.absarc(a - R, H - R, R, Math.PI / 2, 0, true); s.lineTo(a, 0);
    s.lineTo(half, 0); s.lineTo(half, height - r); s.absarc(half - r, height - r, r, 0, Math.PI / 2, false);
    s.lineTo(-half + r, height); s.absarc(-half + r, height - r, r, Math.PI / 2, Math.PI, false); s.lineTo(-half, 0);
    return s;
  };
  const extrude = (shape, depth, bevel) => new THREE.ExtrudeGeometry(shape, { depth, curveSegments: 14, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 });
  const archGeo = extrude(archShape(3.9, 5.6, 1.9, 0.75), 0.9, 0.09);
  const ledGeo = extrude(archShape(4.17, 5.87, 2.17, 0.1), 0.03, 0);
  const archMat = cast(0xd0cdc8, 2.4, 0.8, 0.5), ledMat = new THREE.MeshBasicMaterial({ color: LED });
  const bays = [[0, 0, 0, 1.12]];
  for (let z = -BAY; z >= HALL_END; z -= BAY) bays.push([0, 0, z]);
  bays.push([0, 0, LAST_GATE, 1.5]);
  many(archGeo, archMat, bays);
  many(ledGeo, ledMat, bays.map(([x, y, z, s = 1]) => [x, y, z + 0.985 * s, s]));
  // Plinths, so every arch stands on something
  const plinth = extrude(new THREE.Shape([[-0.62, -0.75], [0.62, -0.75], [0.62, 0.75], [-0.62, 0.75]].map(p => new THREE.Vector2(...p))), 0.26, 0.09).rotateX(-Math.PI / 2);
  many(plinth, archMat, bays.flatMap(([, , z, s = 1]) => [-1, 1].map(k => [k * 4.28 * s, 0, z + 0.45 * s, s])));

  // Walls of tall fins, and a ceiling with a skylight down the middle
  const navy = std(0x0d1a38, 0.32, 0.55), fins = [];
  for (let z = -2.4; z > HALL_END; z -= 1.4) fins.push([-5.5, 3.3, z], [5.5, 3.3, z]);
  many(box(0.2, 6.6, 0.6), navy, fins);
  const ceil = cast(0xa8a6a2, 3.4, 1, 0.5), length = -HALL_END - 2;
  for (const s of [-1, 1]) add(box(5.4, 0.2, length), ceil, s * 3.5, 6.98, HALL_END / 2 - 1).rotation.z = -s * 0.24;

  // ---------- Plaza: the name in giant letters around the gate ----------
  const font = new THREE.Font(outlines), words = content.name.trim().toUpperCase().split(/\s+/);
  const half = Math.ceil(words[0].length / 2);
  const [left, right] = words.length > 1 ? [words[0], words.slice(1).join(' ')] : [words[0].slice(0, half), words[0].slice(half)];
  const inkMat = std(0x0a1428, 0.2, 0.35);
  const letters = [[left, -1], [right, 1]].map(([word, s]) => {
    const g = new THREE.Group();
    scene.add(g);
    g.position.set(s * 5.5, 0, 0.2);
    if (!word) return { g, width: 0 };
    const geo = new THREE.TextGeometry(word, { font, size: 7.6, depth: 1.7, curveSegments: 8, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.07, bevelSegments: 3 });
    geo.computeBoundingBox();
    const b = geo.boundingBox, width = b.max.x - b.min.x;
    add(geo, inkMat, s < 0 ? -b.max.x : -b.min.x, -b.min.y, -1.2, g);
    return { g, width };
  });
  const widest = Math.max(...letters.map(l => l.width));

  const doors = [-1, 1].map(s => { // folds open like a concertina
    const g = new THREE.Group();
    g.position.set(s * 4.35, 0, 0.25);
    for (let i = 0; i < 11; i++) add(box(0.36, 6.2, 0.18), navy, -s * (0.2 + i * 0.395), 3.1, i % 2 ? 0.07 : -0.07, g);
    scene.add(g);
    return g;
  });
  const posts = [];
  for (let z = 5; z < 27; z += 4.2) posts.push([-3.4, 0, z], [3.4, 0, z]);
  for (let z = HALL_END - 6; z > LAST_GATE; z -= 5) posts.push([-5.4, 0, z], [5.4, 0, z]);
  many(new THREE.CylinderGeometry(0.07, 0.07, 1, 14).translate(0, 0.5, 0), archMat, posts);
  many(new THREE.CylinderGeometry(0.074, 0.074, 0.4, 14).translate(0, 0.72, 0), ledMat, posts);
  const city = new THREE.InstancedMesh(box(1, 1, 1), cast(0xa9b1ba, 9, 1, 0.3), 34), dummy = new THREE.Object3D();
  for (let i = 0; i < 34; i++) { // distant blocks fading into the haze
    const s = i % 2 ? 1 : -1, r = Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1;
    dummy.scale.set(8 + r * 16, 5 + r * 13, 12);
    dummy.position.set(s * (38 + (i % 5) * 13 + r * 12), dummy.scale.y / 2, i < 22 ? 6 - i * 4 : -225 - (i - 22) * 7);
    dummy.updateMatrix();
    city.setMatrixAt(i, dummy.matrix);
  }
  city.frustumCulled = false;
  scene.add(city);

  // ---------- Things that belong to the page's sections ----------
  const $ = s => [...document.querySelectorAll(s)];
  const props = []; // { obj, el, ahead, x }: placed in front of the camera at the moment `el` is centred
  const prop = (obj, el, ahead, x, y = 0) => { scene.add(obj); props.push({ obj, el, ahead, x, y }); return obj; };
  const sideOf = el => (el.classList.contains('r') ? -1 : 1); // the free side next to a card

  const titles = [['about', 'ABOUT'], ['skills', 'SKILLS'], ['experience', 'EXPERIENCE'], ['work', 'WORK'], ['contact', 'CONTACT']].map(([id, word]) => {
    const map = paint(2048, 512, g => {
      g.font = '900 400px Figtree, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
      g.fillText(word, 1024, 270, 2000);
    });
    const dark = ['work', 'contact'].includes(id);
    const m = add(new THREE.PlaneGeometry(7.4, 2.5), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: dark ? 0x050814 : 0x3c4660, opacity: 0.78 }), 0, 0.012, 0);
    m.rotation.x = -Math.PI / 2;
    return { id, m };
  });

  prop(me.root, $('#about .card')[0], 4.6, -1.6);

  const chips = [];
  $('#skills .card').forEach((el, i) => content.skills[i][2].forEach((word, n) => {
    const map = paint(640, 150, g => {
      g.font = '600 66px Figtree, sans-serif';
      const w = Math.min(600, g.measureText(word).width + 90);
      g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(320 - w / 2, 15, w, 120, 60); g.fill();
      g.fillStyle = '#0c1122'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, 320, 80, 540);
    });
    const chip = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 0.45), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    prop(chip, el, 5.5 + n * 1.7, sideOf(el) * (1.1 + (n % 2) * 1.25), 1.15 + (n * 0.77) % 1.9);
    chips.push(chip);
  }));

  const stand = (w, h, map, frame, y) => {
    const g = new THREE.Group();
    add(box(w, h, 0.14), frame, 0, y, 0, g);
    add(new THREE.PlaneGeometry(w - 0.02, h - 0.02), new THREE.MeshBasicMaterial({ map }), 0, y, 0.075, g);
    add(box(w, 0.045, 0.16), ledMat, 0, y - h / 2 - 0.022, 0.01, g);
    return g;
  };
  const lines = (g, text, x, y, width, height) => { // wraps text, returns the next free y
    let line = '';
    for (const word of text.split(' ')) {
      if (line && g.measureText(line + ' ' + word).width > width) { g.fillText(line, x, y); y += height; line = word; } else line = line ? line + ' ' + word : word;
    }
    g.fillText(line, x, y);
    return y + height;
  };
  const paper = std(0xe6e6e4, 0.5);
  $('#experience .card').forEach((el, i) => {
    const [when, org, role] = content.experience[i];
    const map = paint(720, 1160, g => {
      g.fillStyle = '#e4e4e2'; g.fillRect(0, 0, 720, 1160);
      g.fillStyle = '#0c1122'; g.font = '600 78px Figtree, sans-serif';
      const y = lines(g, org, 56, 150, 600, 84);
      g.fillStyle = '#6b7282'; g.font = '500 36px Figtree, sans-serif'; g.fillText(role, 56, y, 600);
      g.lineWidth = 5; // skyline of rounded bars
      for (let n = 0; n < 9; n++) { const h = 60 + ((n * 7 + i * 5) % 9) * 32; g.fillStyle = n === 6 ? '#ff6f52' : '#0c1122'; g.beginPath(); g.roundRect(60 + n * 68, 850 - h, 42, h, 21); g.fill(); }
      g.fillStyle = '#c4c5c7'; g.font = '900 190px Figtree, sans-serif'; g.fillText(when, 46, 1090, 640);
    });
    const poster = stand(2.05, 3.3, map, paper, 1.72);
    poster.rotation.y = -sideOf(el) * 0.42;
    prop(poster, el, 6.6, sideOf(el) * 2.35);
  });
  $('#work .card').slice(1).forEach((el, i) => {
    const [title, kind, , steps] = content.work[i];
    const map = paint(1400, 860, g => {
      const bg = g.createLinearGradient(0, 0, 0, 860);
      bg.addColorStop(0, '#101c52'); bg.addColorStop(1, '#070c26');
      g.fillStyle = bg; g.fillRect(0, 0, 1400, 860);
      g.fillStyle = '#93a0cf'; g.font = '500 34px Figtree, sans-serif'; g.fillText(kind, 80, 110);
      g.fillStyle = '#ffffff'; g.font = '600 112px Figtree, sans-serif'; lines(g, title, 76, 250, 1200, 116);
      g.font = '600 34px Figtree, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3;
      steps.forEach((s, n) => {
        const w = 250, x = 80 + n * 330, last = n === steps.length - 1;
        g.strokeStyle = g.fillStyle = last ? '#ff8a5e' : '#7f93e6';
        g.beginPath(); g.roundRect(x, 620, w, 92, 46); if (last) g.fill(); else g.stroke();
        if (!last) { g.beginPath(); g.moveTo(x + w, 666); g.lineTo(x + 330, 666); g.stroke(); }
        g.fillStyle = last ? '#150a08' : '#e7ebff'; g.fillText(s, x + w / 2, 668, w - 30);
      });
    });
    const screen = stand(4.3, 2.64, map, navy, 2.25);
    for (const x of [-1.5, 1.5]) add(box(0.07, 0.95, 0.07), navy, x, 0.47, 0, screen);
    screen.rotation.y = -sideOf(el) * 0.45;
    prop(screen, el, 7, sideOf(el) * 2.3);
  });

  // ---------- Living things ----------
  const contact = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, color: 0x05070c, map: paint(128, 128, g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,.75)'); r.addColorStop(0.5, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }) });
  for (const [who, w, d] of [[ride.root, 1.9, 3.7], [me.root, 0.8, 0.6]]) { // soft darkness where feet meet the floor
    const m = add(new THREE.PlaneGeometry(w, d), contact, 0, 0.008, 0, who);
    m.rotation.x = -Math.PI / 2; m.castShadow = false;
  }
  ride.root.scale.setScalar(0.86); // a very mini car
  scene.add(ride.root, ride.smoke);
  const check = paint(1024, 128, g => { g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#0b0c10'; for (let i = 0; i < 48; i++) if ((i + (i >> 4)) % 2) g.fillRect((i % 16) * 64, (i >> 4) * 43, 64, 43); });
  for (const [z, w] of [[-1.6, 7.6], [-243, 9]]) { // start and finish line
    const m = add(new THREE.PlaneGeometry(w, w / 8), new THREE.MeshStandardMaterial({ map: check, roughness: 0.5, transparent: true, opacity: 0.9 }), 0, 0.011, z);
    m.rotation.x = -Math.PI / 2; m.castShadow = false;
  }
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.2, 0, 0, 0.22, 0.55, 0.12, 0.02, 0.55, 0.12, 0.02, 0, 0, 0.22, 1.15, 0, 0.2], 3));
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x0b1526, side: THREE.DoubleSide });
  const birds = Array.from({ length: 11 }, () => {
    const b = new THREE.Group();
    add(new THREE.SphereGeometry(0.13, 10, 8), birdMat, 0, 0, 0, b).scale.set(0.7, 0.7, 2.6);
    const wings = [1, -1].map(s => { const w = add(wing, birdMat, 0, 0, 0, b); w.scale.x = s; return w; });
    scene.add(b);
    return { b, wings };
  });
  const speck = paint(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const sparkPos = new Float32Array(140 * 3), sparks = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: speck, color: new THREE.Color(2.4, 1.3, 0.45), size: 0.13, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.geometry.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparks.frustumCulled = false;
  scene.add(sparks);

  // ---------- Post-processing ----------
  const composer = new THREE.EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(4, 4), 0.2, 0.45, 1);
  composer.addPass(new THREE.RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new THREE.OutputPass());

  // ---------- Scroll position to camera position ----------
  let path = [], tall = false, squeeze = 1, zStart = 30, ratio = Math.min(devicePixelRatio, 1.75);
  const zAt = y => {
    const i = Math.max(1, path.findIndex(k => y <= k[0]));
    const [a, b] = y >= path.at(-1)[0] ? [path.at(-1), path.at(-1)] : [path[i - 1], path[i]];
    return a === b ? a[1] : a[1] + (b[1] - a[1]) * (y - a[0]) / Math.max(1, b[0] - a[0]);
  };
  const layout = () => {
    const w = innerWidth, h = innerHeight, pageTop = el => el.getBoundingClientRect().top + scrollY;
    renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio);
    renderer.setSize(w, h, false); composer.setSize(w, h);
    floor.getRenderTarget().setSize(Math.round(w * ratio * 0.5), Math.round(h * ratio * 0.5));
    camera.aspect = w / h;
    tall = camera.aspect < 0.95;
    squeeze = tall ? 0.55 : Math.min(1, camera.aspect / 1.5);
    camera.fov = tall ? 66 : 50;
    camera.updateProjectionMatrix();
    // Step back until the whole name fits; past 46 m shrink the letters instead.
    const view = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect * 0.93;
    zStart = Math.min(46, Math.max(26, (widest + 5.6) / view + 1.5));
    const fit = Math.min(1, Math.max(0.2, ((zStart - 1.5) * view - 5.6) / widest));
    letters.forEach(l => l.g.scale.setScalar(fit));

    const top = id => pageTop(document.getElementById(id)), end = document.documentElement.scrollHeight - h;
    path = [[0, zStart], [top('about') - h * 0.25, -3], [top('skills') - h * 0.4, -52], [top('experience') - h * 0.4, -110], [top('work') - h * 0.4, -160], [Math.max(top('contact') - h * 0.3, top('work') + 1), -232], [end + 1, -250]];
    props.forEach(({ obj, el, ahead, x, y }) => obj.position.set(x * squeeze, y, zAt(pageTop(el) + el.offsetHeight / 2 - h / 2) - ahead));
    titles.forEach(({ id, m }) => { m.position.z = id === 'contact' ? -255.5 : zAt(top(id) - h * 0.4) - 10; });
  };
  layout();
  let timer;
  addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(layout, 120); });

  const mouse = { x: 0, y: 0 }, ray = new THREE.Raycaster(), tip = new THREE.Vector3();
  addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; });
  addEventListener('click', e => { // tap the car: it flashes its lights, and honks if sound is on
    if (e.target.closest('a, button')) return;
    ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
    if (ray.intersectObject(ride.root, true).length) { ride.honk(); dispatchEvent(new Event('honk')); }
  });

  // ---------- Frame ----------
  const bubble = document.getElementById('bubble'), mix = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;
  const smooth = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }; // a may be larger than b
  let camZ = zAt(scrollY), last = 0, t = 0, still = 9, yaw = Math.PI, carX = 0, lookX = 0, lookY = 0, slow = 0, frames = 0;
  let carZ = Math.min(camZ - 9, 15), sideNow = 1;
  const fixedQuality = new URLSearchParams(location.search).has('hq');

  const frame = ms => {
    const real = (ms - last) / 1000, dt = clamp(real, 0.001, 0.1);
    last = ms;
    if (!calm) t += dt;
    const ease = k => (calm ? 1 : 1 - Math.exp(-dt * k));
    const aim = zAt(scrollY), rush = clamp((camZ - aim) * 0.35, 0, 6); // rush: how hard the viewer is scrolling ahead
    camZ += (aim - camZ) * ease(4.5);
    lookX += (mouse.x - lookX) * ease(3); lookY += (mouse.y - lookY) * ease(3);

    // Mood
    let i = moods.findIndex(m => m.z < camZ);
    i = i < 0 ? moods.length - 1 : Math.max(1, i);
    const a = moods[i - 1], b = moods[i], k = clamp((a.z - camZ) / (a.z - b.z), 0, 1);
    [scene.fog.color, skyU.uTop.value, skyU.uCloud.value, floorMat.color].forEach((c, n) => c.lerpColors(a.c[n], b.c[n], k));
    const [hemiI, sunI, envI, led, stars] = a.n.map((v, n) => mix(v, b.n[n], k));
    hemi.intensity = hemiI; sun.intensity = sunI; scene.environmentIntensity = envI;
    hemi.color.lerpColors(skyDay, skyNight, smooth(-130, -160, camZ));
    sun.color.lerpColors(sunDay, sunLow, clamp((-104 - camZ) / 30, 0, 1));
    const low = smooth(-100, -140, camZ) * (camZ > -160 ? 1 : 0), reach = camZ - 11; // the sun sinks as you walk
    sun.target.position.set(0, 0, reach);
    sun.position.set(mix(15, 21, low), mix(20, 9, low), reach + mix(9, 5, low));
    ledMat.color.copy(LED).multiplyScalar(led);
    glow.forEach((l, n) => { l.position.set(0, 4.6, Math.round((camZ - 5 - n * 7) / BAY) * BAY + 1.4); l.intensity = Math.max(0, led - 1.38) * (camZ < 1 ? 24 : 0); });
    skyU.uStars.value = stars; skyU.uTime.value = t;

    // Camera
    const plaza = smooth(2, zStart, camZ);
    camera.position.set(lookX * 0.3 + Math.sin(camZ * 0.05) * 0.25 * (1 - plaza), 1.75 + plaza * 0.5 - lookY * 0.12, camZ);
    camera.rotation.set(0.035 + plaza * (tall ? 0.02 : 0.085) - lookY * 0.012, -lookX * 0.035, 0, 'YXZ');
    const open = smooth(19, 7, camZ);
    doors.forEach(d => { d.scale.x = mix(1, 0.1, open); });

    // Car: drives ahead while you scroll, swings round to face you when you stop, comes in close before Skills
    const peek = Math.exp(-(((camZ + 46) / 3.5) ** 2)), finale = smooth(-244, -249, camZ);
    const goalZ = Math.min(camZ - mix(mix(tall ? 8.4 : 7.4, tall ? 5 : 3.9, peek), tall ? 11 : 6.6, finale) - rush, 15);
    const before = carZ;
    carZ += (goalZ - carZ) * ease(5);
    carZ = Math.min(carZ, camZ - mix(5.6, 3.7, peek)); // never closer to the camera than this
    const dz = carZ - before;
    const near = props.reduce((best, p) => (p.obj.position.z < camZ && (!best || p.obj.position.z > best.obj.position.z) ? p : best), null);
    if (near) sideNow = Math.sign(near.x);
    const beside = camZ < -50 ? sideNow * 0.5 : camZ < 8 ? 0.4 : 0; // keeps clear of the person in About
    carX += (mix(beside, tall ? 0 : 2.7, finale) * squeeze - carX) * ease(2);
    still = Math.abs(dz) / dt > 1.6 ? 0 : still + dt;
    const parked = still > 0.35 || peek > 0.5 || finale > 0.5, turn = (carX > 0 ? -1 : 1) * 0.62;
    yaw += ((parked ? turn : dz > 0 ? 0 : Math.PI) - yaw) * ease(parked ? 3.2 : 5);
    ride.root.position.set(carX, 0, carZ);
    ride.root.rotation.y = yaw;
    ride.update(t, dt, dz * Math.cos(yaw), yaw, smooth(-120, -160, camZ), camera);
    dispatchEvent(new CustomEvent('drive', { detail: Math.abs(ride.speed) }));

    me.update(t, clamp(Math.atan2(camera.position.x - me.root.position.x, camZ - me.root.position.z), -0.7, 0.7));
    chips.forEach((c, n) => { c.quaternion.copy(camera.quaternion); c.position.y += Math.sin(t * 1.4 + n * 1.9) * 0.0016; });
    const flock = camZ > -40 ? [0, -14] : [0, -285];
    birds.forEach(({ b: bird, wings }, n) => {
      const q = t * 0.16 + n * 0.11 + (n % 3) * 0.05;
      bird.position.set(Math.cos(q) * (17 + (n % 4) * 2.4), 14 + (n % 5) * 1.1 + Math.sin(t * 0.8 + n) * 0.5, flock[1] + Math.sin(q) * 12);
      bird.rotation.y = -q + Math.PI;
      const flap = Math.sin(t * 7 + n * 1.3) * 0.55;
      wings[0].rotation.z = flap; wings[1].rotation.z = -flap;
    });

    // Finale
    glow[1].position.lerp(tip.set(carX - 1.2, 2.5, carZ + 2.6), finale); // key light for the farewell
    sparks.visible = finale > 0.02;
    if (sparks.visible) {
      for (let n = 0; n < 140; n++) {
        const age = (t * 0.32 + n * 0.0713) % 1, ang = n * 2.399, r = (1.7 + (n % 7) * 0.3) * (0.3 + age);
        sparkPos.set([carX + Math.cos(ang) * r, 0.1 + age * (1.8 + (n % 5) * 0.5), carZ + Math.sin(ang) * r], n * 3);
      }
      sparks.geometry.attributes.position.needsUpdate = true;
      sparks.material.opacity = finale;
    }
    const greet = finale > 0.9;
    if (bubble.hidden === greet) bubble.hidden = !greet;
    if (greet) {
      camera.updateMatrixWorld();
      tip.set(carX, 1.5, carZ).project(camera);
      const w = bubble.offsetWidth / 2 + 10;
      bubble.style.left = clamp((tip.x + 1) / 2 * innerWidth, w, innerWidth - w) + 'px';
      bubble.style.top = (1 - tip.y) / 2 * innerHeight + 'px';
    }

    if (bloom.enabled) composer.render(); else renderer.render(scene, camera);

    // On slower devices trade sharpness, then shadows, then glow, for smoothness
    if (!fixedQuality && real < 0.5 && ++frames > 30) {
      slow += real;
      if (frames === 90) {
        if (slow / 60 > 0.026) { if (ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.75); layout(); } else if (sun.castShadow) sun.castShadow = false; else bloom.enabled = false; }
        slow = 0; frames = 0;
      }
    }
  };
  renderer.compile(scene, camera);
  renderer.setAnimationLoop(frame);
}
