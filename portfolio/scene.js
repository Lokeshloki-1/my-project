import * as THREE from './vendor/three.bundle.min.js';
import { elephant, person } from './characters.js';

const BAY = 7, HALL_END = -238, LAST_GATE = -264;
const LED = new THREE.Color(1, 0.62, 0.3);

// The mood of the world along the walk (z in metres): fog/horizon, sky top, clouds, floor and lights.
const moods = [
  // z      fog       top       cloud     floor     hemi sun  env  led  stars sunlit stripes on the floor
  [20,   0xa9b8c8, 0x27405c, 0x8fa2b8, 0x8b98a8, 0.7, 0.9, 0.22, 1.7, 0, 0],
  [-6,   0xd5dbe2, 0x6f88a3, 0xe6ebf0, 0xc4c9d0, 1.25, 1.25, 0.3, 1.35, 0, 0.6],
  [-104, 0xdfe2e6, 0x7f97b0, 0xf2f4f6, 0xcdd0d5, 1.3, 1.3, 0.32, 1.35, 0, 1],
  [-138, 0xe0a27a, 0x5a5f86, 0xffb48a, 0xa88774, 0.6, 1.0, 0.18, 1.6, 0, 0.8],
  [-166, 0x131a38, 0x0a1130, 0x41304f, 0x2a3148, 0.4, 0.4, 0.09, 1.9, 0.5, 0],
  [-250, 0x0a1130, 0x040818, 0x101a3c, 0x1a2036, 0.4, 0.38, 0.08, 2.0, 1, 0],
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
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x7d8799, 1), sun = new THREE.DirectionalLight(0xfff0dd, 1);
  sun.position.set(5, 9, 7);
  scene.add(hemi, sun);

  const fonts = Promise.all(['500', '700', '900'].map(w => document.fonts.load(`${w} 40px Figtree`)));
  const [outlines] = await Promise.all([fetch(new URL('fonts/figtree-black.json', import.meta.url)).then(r => r.json()), fonts]);

  // Helpers
  const std = (color, roughness = 0.4, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const many = (geo, mat, spots) => {
    const m = new THREE.InstancedMesh(geo, mat, spots.length), o = new THREE.Object3D();
    spots.forEach(([x, y, z, s = 1], i) => { o.position.set(x, y, z); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.frustumCulled = false;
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

  // ---------- Polished floor with a real, blurred reflection ----------
  const floor = new THREE.Reflector(new THREE.PlaneGeometry(420, 460), {
    textureWidth: 512, textureHeight: 512, clipBias: 0.002, multisample: 0,
    shader: {
      name: 'PolishedFloor',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uBase: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uStripe: { value: 0 } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 uBase, uFog; uniform float uStripe; varying vec4 vUv; varying vec3 vW; ${noise}
        void main(){
          vec2 uv = vUv.xy / vUv.w; float dist = distance(cameraPosition, vW);
          float rough = .6 + .8 * noise(vW.xz * .6);
          vec3 refl = vec3(0.); float sum = 0.;
          for (int i = -4; i <= 4; i++) { float f = float(i), w = exp(-f*f*.12);
            refl += w * texture2D(tDiffuse, uv + vec2((mod(f, 2.) - .5) * .0016, f * .0034) * rough).rgb; sum += w; }
          refl /= sum;
          vec2 tile = abs(fract(vW.xz / vec2(3.2, 3.5) + vec2(.5, 0.)) - .5);
          float seam = 1. - smoothstep(.0, .006 + dist * .0006, .5 - max(tile.x, tile.y));
          vec3 base = uBase * (1. - .22 * seam * smoothstep(60., 10., dist)) * (.96 + .08 * noise(vW.xz * 1.7));
          float hall = step(vW.z, -1.) * smoothstep(5.4, 4.2, abs(vW.x));
          float beam = smoothstep(.1, .9, sin((vW.z + vW.x * .55) * 3.6) * .5 + .5) * noise(vW.xz * .22 + 4.);
          base *= 1. + uStripe * hall * (beam * .55 - .1);
          vec3 v = normalize(cameraPosition - vW);
          float fres = mix(.26, .82, pow(1. - v.y, 4.));
          vec3 col = mix(base, refl, fres);
          col = mix(col, uFog, smoothstep(35., 150., dist));
          gl_FragColor = vec4(col, 1.); }`,
    },
  });
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -120;
  scene.add(floor);
  const floorU = floor.material.uniforms;
  floorU.uFog.value = scene.fog.color;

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
  const archMat = std(0xb9bdc4, 0.34), ledMat = new THREE.MeshBasicMaterial({ color: LED });
  const bays = [[0, 0, 0, 1.12]];
  for (let z = -BAY; z >= HALL_END; z -= BAY) bays.push([0, 0, z]);
  bays.push([0, 0, LAST_GATE, 1.5]);
  many(archGeo, archMat, bays);
  many(ledGeo, ledMat, bays.map(([x, y, z, s = 1]) => [x, y, z + 0.985 * s, s]));
  // Plinths, so every arch stands on something
  const plinth = extrude(new THREE.Shape([[-0.62, -0.75], [0.62, -0.75], [0.62, 0.75], [-0.62, 0.75]].map(p => new THREE.Vector2(...p))), 0.26, 0.09).rotateX(-Math.PI / 2);
  many(plinth, archMat, bays.flatMap(([, , z, s = 1]) => [-1, 1].map(k => [k * 4.28 * s, 0, z + 0.45 * s, s])));

  // Walls of tall fins, and a ceiling with a skylight down the middle
  const navy = std(0x081434, 0.4), fins = [];
  for (let z = -2.4; z > HALL_END; z -= 1.4) fins.push([-5.5, 3.3, z], [5.5, 3.3, z]);
  many(box(0.2, 6.6, 0.6), navy, fins);
  const ceil = std(0x9aa1ab, 0.7), length = -HALL_END - 2;
  for (const s of [-1, 1]) add(box(5.4, 0.2, length), ceil, s * 3.5, 6.98, HALL_END / 2 - 1).rotation.z = -s * 0.24;

  // ---------- Plaza: the name in giant letters around the gate ----------
  const font = new THREE.Font(outlines), words = content.name.trim().toUpperCase().split(/\s+/);
  const half = Math.ceil(words[0].length / 2);
  const [left, right] = words.length > 1 ? [words[0], words.slice(1).join(' ')] : [words[0].slice(0, half), words[0].slice(half)];
  const inkMat = std(0x071226, 0.3, 0.1);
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
  const city = new THREE.InstancedMesh(box(1, 1, 1), std(0x9fadbc, 0.9), 34), dummy = new THREE.Object3D();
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

  const me = person();
  prop(me.root, $('#about .card')[0], 5.4, -1.75);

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
  const pet = elephant();
  pet.root.scale.setScalar(0.66);
  scene.add(pet.root);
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
  addEventListener('click', e => { // tap the elephant and it jumps
    if (e.target.closest('a, button')) return;
    ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
    if (ray.intersectObject(pet.root, true).length) pet.jump();
  });

  // ---------- Frame ----------
  const bubble = document.getElementById('bubble'), mix = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;
  const smooth = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }; // a may be larger than b
  let camZ = zAt(scrollY), last = 0, t = 0, still = 9, yaw = 0, petX = 0, lookX = 0, lookY = 0, slow = 0, frames = 0;
  let petZ = Math.min(camZ - 7, 7), sideNow = 1;
  const fixedQuality = new URLSearchParams(location.search).has('hq');

  const frame = ms => {
    const real = (ms - last) / 1000, dt = clamp(real, 0.001, 0.1);
    last = ms;
    if (!calm) t += dt;
    const ease = k => (calm ? 1 : 1 - Math.exp(-dt * k));
    camZ += (zAt(scrollY) - camZ) * ease(4.5);
    lookX += (mouse.x - lookX) * ease(3); lookY += (mouse.y - lookY) * ease(3);

    // Mood
    let i = moods.findIndex(m => m.z < camZ);
    i = i < 0 ? moods.length - 1 : Math.max(1, i);
    const a = moods[i - 1], b = moods[i], k = clamp((a.z - camZ) / (a.z - b.z), 0, 1);
    [scene.fog.color, skyU.uTop.value, skyU.uCloud.value, floorU.uBase.value].forEach((c, n) => c.lerpColors(a.c[n], b.c[n], k));
    const [hemiI, sunI, env, led, stars, stripe] = a.n.map((v, n) => mix(v, b.n[n], k));
    hemi.intensity = hemiI; sun.intensity = sunI; scene.environmentIntensity = env;
    ledMat.color.copy(LED).multiplyScalar(led);
    skyU.uStars.value = stars; skyU.uTime.value = t; floorU.uStripe.value = stripe;

    // Camera
    const plaza = smooth(2, zStart, camZ);
    camera.position.set(lookX * 0.3 + Math.sin(camZ * 0.05) * 0.25 * (1 - plaza), 1.75 + plaza * 0.5 - lookY * 0.12, camZ);
    camera.rotation.set(0.035 + plaza * (tall ? 0.02 : 0.085) - lookY * 0.012, -lookX * 0.035, 0, 'YXZ');
    const open = smooth(19, 7, camZ);
    doors.forEach(d => { d.scale.x = mix(1, 0.1, open); });

    // Elephant: runs ahead while you scroll, turns to look at you when you stop, peeks in close before Skills
    const peek = Math.exp(-(((camZ + 46) / 3.5) ** 2)), finale = smooth(-244, -249, camZ);
    const goalZ = Math.min(camZ - mix(mix(6.4, 2.7, peek), tall ? 8 : 5, finale), 7);
    const before = petZ;
    petZ += (goalZ - petZ) * ease(7);
    const dz = petZ - before;
    const near = props.reduce((best, p) => (p.obj.position.z < camZ && (!best || p.obj.position.z > best.obj.position.z) ? p : best), null);
    if (near) sideNow = Math.sign(near.x);
    const beside = camZ < -2 ? sideNow * 0.45 : 0.9;
    petX += (mix(beside, tall ? 0 : 2.15, finale) * squeeze - petX) * ease(2);
    still = Math.abs(dz) / dt > 0.7 ? 0 : still + dt;
    const facing = still > 0.6 || peek > 0.5 || finale > 0.5 ? -petX * 0.12 + 0.35 * (1 - finale) : dz > 0 ? 0 : Math.PI;
    yaw += (facing - yaw) * ease(6);
    pet.root.position.set(petX, 0, petZ);
    pet.root.rotation.y = yaw;
    pet.update(t, dt, Math.abs(dz), finale, lookX);

    me.update(t);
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
    sparks.visible = finale > 0.02;
    if (sparks.visible) {
      for (let n = 0; n < 140; n++) {
        const age = (t * 0.32 + n * 0.0713) % 1, ang = n * 2.399, r = (0.5 + (n % 7) * 0.22) * (0.3 + age);
        sparkPos.set([petX + Math.cos(ang) * r, 0.1 + age * (1.8 + (n % 5) * 0.5), petZ + Math.sin(ang) * r], n * 3);
      }
      sparks.geometry.attributes.position.needsUpdate = true;
      sparks.material.opacity = finale;
    }
    const greet = finale > 0.9;
    if (bubble.hidden === greet) bubble.hidden = !greet;
    if (greet) {
      camera.updateMatrixWorld();
      tip.set(petX, 1.62, petZ).project(camera);
      const w = bubble.offsetWidth / 2 + 10;
      bubble.style.left = clamp((tip.x + 1) / 2 * innerWidth, w, innerWidth - w) + 'px';
      bubble.style.top = (1 - tip.y) / 2 * innerHeight + 'px';
    }

    if (bloom.enabled) composer.render(); else renderer.render(scene, camera);

    // On slower devices trade sharpness, then glow, for smoothness
    if (!fixedQuality && real < 0.5 && ++frames > 30) {
      slow += real;
      if (frames === 90) {
        if (slow / 60 > 0.026) { if (ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.75); layout(); } else bloom.enabled = false; }
        slow = 0; frames = 0;
      }
    }
  };
  renderer.compile(scene, camera);
  renderer.setAnimationLoop(frame);
}
