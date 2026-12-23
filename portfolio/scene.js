import * as THREE from './vendor/three.module.min.js';

const GATES = 26, GAP = 9, END = (GATES - 2) * GAP;

export function start(content) {
  const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('scene'), antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const sky = new THREE.Color();
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 25, 120);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 300);
  scene.add(new THREE.HemisphereLight(0xfff1dd, 0x223355, 2));

  const mesh = (geo, mat, x = 0, y = 0, z = 0, parent = scene) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const solid = color => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.2 });
  const glow = color => new THREE.MeshBasicMaterial({ color });

  // Sea
  const sea = mesh(new THREE.PlaneGeometry(600, 900, 60, 90), new THREE.MeshStandardMaterial({ color: 0x1565a8, roughness: 0.35, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.74, depthWrite: false }), 0, -2.2, -END / 2);
  sea.rotation.x = -Math.PI / 2;
  const seaPos = sea.geometry.attributes.position;

  // Stepping stones and hexagon gates
  const stone = new THREE.CylinderGeometry(1.5, 1.7, 0.4, 6);
  const stoneMat = solid(0xd9d3c7);
  const mirror = new THREE.Group(); // reflected about the sea level (y = -2.2)
  mirror.scale.y = -1;
  mirror.position.y = -4.4;
  scene.add(mirror);
  for (let z = 6; z > -END - 10; z -= 4) mesh(stone, stoneMat, 0, -1.8, z);
  const frame = new THREE.TorusGeometry(5, 0.28, 8, 6);
  const trim = new THREE.TorusGeometry(4.6, 0.06, 6, 6);
  const frameMat = solid(0x2b2f4a), trimMat = glow(0xffb36b);
  for (let i = 1; i < GATES; i++) {
    for (const parent of [scene, mirror]) {
      mesh(frame, frameMat, 0, 1.6, -i * GAP, parent);
      mesh(trim, trimMat, 0, 1.6, -i * GAP + 0.1, parent);
    }
  }

  // Side walls of tall fins, and a lamp on both sides of the path between gates
  const box = (w, h, d, mat, x, y, z, parent = scene) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
  const fin = new THREE.BoxGeometry(0.25, 11, 1.1), finMat = solid(0x17213f);
  const post = new THREE.CylinderGeometry(0.07, 0.1, 1.1, 8), bulb = new THREE.SphereGeometry(0.16, 12, 8);
  const lampMat = glow(0xffd9a0);
  const count = Math.ceil((END + 40) / 3);
  const fins = new THREE.InstancedMesh(fin, finMat, count * 2);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    for (const [n, x] of [[0, -9], [1, 9]]) fins.setMatrixAt(i * 2 + n, matrix.makeTranslation(x, 2.6, 8 - i * 3));
  }
  scene.add(fins);
  for (let i = 0; i < GATES; i++) {
    for (const x of [-2.6, 2.6]) {
      const z = -i * GAP - GAP / 2;
      for (const parent of [scene, mirror]) {
        mesh(post, frameMat, x, -1.55, z, parent);
        mesh(bulb, lampMat, x, -0.9, z, parent);
      }
    }
  }

  const label = (w, h, draw) => {
    const el = document.createElement('canvas');
    el.width = w; el.height = h;
    draw(el.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(el);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return new THREE.MeshBasicMaterial({ map: t, transparent: true });
  };
  const plane = (w, h, mat, x, y, z, parent = scene) => mesh(new THREE.PlaneGeometry(w, h), mat, x, y, z, parent);

  // Section titles painted on the path
  const floors = ['About', 'Skills', 'Work', 'Contact'].map(word => {
    const m = plane(5, 1.25, label(1024, 256, g => {
      g.font = '900 190px system-ui, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
      g.fillText(word.toUpperCase(), 512, 140, 980);
    }), 0, -1.55, 0);
    m.rotation.x = -Math.PI / 2;
    return m;
  });

  // A cartoon character who waves next to the About card
  const person = new THREE.Group();
  scene.add(person);
  const skin = solid(0xb9805a), shirt = solid(0xf4f1ea), jeans = solid(0x24365e), hair = solid(0x17100d);
  const capsule = (r, l, mat, x, y, z, parent) => mesh(new THREE.CapsuleGeometry(r, l, 6, 16), mat, x, y, z, parent);
  for (const x of [-0.2, 0.2]) {
    capsule(0.15, 0.75, jeans, x, 0.55, 0, person);
    box(0.3, 0.16, 0.46, hair, x, 0.08, 0.07, person);
  }
  capsule(0.36, 0.55, shirt, 0, 1.45, 0, person);
  mesh(new THREE.SphereGeometry(0.3, 24, 16), skin, 0, 2.28, 0, person);
  mesh(new THREE.SphereGeometry(0.315, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.42), hair, 0, 2.3, -0.02, person).rotation.x = -0.25;
  for (const x of [-0.1, 0.1]) mesh(new THREE.SphereGeometry(0.035, 8, 8), hair, x, 2.3, 0.29, person);
  capsule(0.1, 0.7, shirt, -0.5, 1.4, 0, person).rotation.z = -0.15;
  const arm = new THREE.Group(); // shoulder pivot for the wave
  arm.position.set(0.42, 1.75, 0);
  person.add(arm);
  capsule(0.1, 0.65, shirt, 0, 0.4, 0, arm);
  mesh(new THREE.SphereGeometry(0.13, 12, 8), skin, 0, 0.88, 0, arm);

  // Skill names floating beside the Skills card
  const chips = content.skills.flatMap(([, list]) => list).map(word => plane(1.9, 0.48, label(512, 128, g => {
    g.fillStyle = '#f7f4ee';
    g.beginPath(); g.roundRect(4, 4, 504, 120, 60); g.fill();
    g.font = '600 54px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#0b1026';
    g.fillText(word, 256, 68, 460);
  }), 0, 0, 0));

  // One standing board per project, beside the Work card
  const boards = content.work.map(([title, text, stack], i) => {
    const board = new THREE.Group();
    scene.add(board);
    box(4.3, 2.7, 0.16, frameMat, 0, 0, -0.1, board);
    box(4.3, 0.07, 0.2, trimMat, 0, -1.37, -0.08, board);
    box(0.14, 1.2, 0.14, frameMat, 0, -1.9, -0.1, board);
    plane(4.1, 2.5, label(1024, 624, g => {
      g.fillStyle = '#101a3d'; g.fillRect(0, 0, 1024, 624);
      g.fillStyle = '#ffb36b'; g.font = '600 40px monospace';
      g.fillText(String(i + 1).padStart(2, '0'), 60, 90);
      g.fillStyle = '#ffffff'; g.font = '800 80px system-ui, sans-serif';
      g.fillText(title, 60, 210, 900);
      g.fillStyle = '#c3cbe6'; g.font = '40px system-ui, sans-serif';
      g.fillText(text, 60, 300, 900);
      g.strokeStyle = '#6f86d6'; g.lineWidth = 4;
      for (let n = 0; n < 4; n++) {
        g.strokeRect(60 + n * 240, 390, 180, 80);
        if (n < 3) { g.beginPath(); g.moveTo(240 + n * 240, 430); g.lineTo(300 + n * 240, 430); g.stroke(); }
      }
      g.fillStyle = '#8f9bc4'; g.font = '34px monospace';
      g.fillText(stack, 60, 560, 900);
    }), 0, 0, 0, board);
    return board;
  });

  // Name standing over the far horizon
  const canvas = document.createElement('canvas');
  canvas.width = 2048; canvas.height = 320;
  const g = canvas.getContext('2d');
  g.font = '900 230px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#0b1026';
  g.fillText(content.name.toUpperCase(), 1024, 170, 2000);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const name = mesh(new THREE.PlaneGeometry(18, 2.82), new THREE.MeshBasicMaterial({ map: tex, transparent: true }), 0, -0.9, -4);

  // "Bit", the robot drone guide
  const bit = new THREE.Group();
  scene.add(bit);
  const shell = solid(0x35c6b0);
  mesh(new THREE.SphereGeometry(0.42, 24, 16), shell, 0, 0, 0, bit);
  mesh(new THREE.SphereGeometry(0.3, 24, 16), solid(0x0b1026), 0, 0.02, 0.2, bit);
  for (const x of [-0.1, 0.1]) mesh(new THREE.SphereGeometry(0.05, 8, 8), glow(0xbdfff3), x, 0.06, 0.5, bit);
  mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), frameMat, 0, 0.52, 0, bit);
  mesh(new THREE.SphereGeometry(0.07, 8, 8), glow(0xff7a59), 0, 0.7, 0, bit);
  for (const x of [-0.5, 0.5]) mesh(new THREE.SphereGeometry(0.13, 12, 8), shell, x, -0.12, 0, bit);
  const halo = mesh(new THREE.TorusGeometry(0.66, 0.04, 8, 40), glow(0xffd27d), 0, 0, 0, bit);

  // Stars at night, lanterns at the end
  const starPos = new Float32Array(1500 * 3);
  for (let i = 0; i < starPos.length; i += 3) {
    starPos.set([(Math.random() - 0.5) * 300, Math.random() * 90 + 6, -Math.random() * (END + 150)], i);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, transparent: true, fog: false });
  scene.add(new THREE.Points(starGeo, starMat));
  const lanternGeo = new THREE.CylinderGeometry(0.22, 0.16, 0.4, 8);
  const lanterns = Array.from({ length: 40 }, () =>
    mesh(lanternGeo, glow(0xffa552), (Math.random() - 0.5) * 24, Math.random() * 12, -END - 6 - Math.random() * 25));

  const animals = addAnimals(scene, mesh, solid, glow);

  const dusk = new THREE.Color(0xe8927c), blue = new THREE.Color(0x4a6fa5), night = new THREE.Color(0x070b1f);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 78 : 60;
    camera.updateProjectionMatrix();
    // Keep the whole name on screen on narrow phones (it sits 13 units from the camera).
    name.scale.setScalar(Math.min(1, 26 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect * 0.92 / 18));
  };
  const zAt = id => {
    const max = document.documentElement.scrollHeight - innerHeight;
    return 9 - Math.min(1, document.getElementById(id).offsetTop / Math.max(1, max)) * END;
  };
  const place = () => {
    const side = Math.min(1, camera.aspect); // pull props inward on narrow screens
    ['about', 'skills', 'work', 'contact'].forEach((id, i) => { floors[i].position.z = zAt(id) - 9; });
    person.position.set(-2.4 * side - 0.3, -1.6, zAt('about') - 15);
    chips.forEach((chip, i) => {
      chip.position.set((1.3 + (i % 3) * 1.1) * side, -0.4 + (i * 1.7) % 3.6, zAt('skills') - 10 - i * 2.6);
    });
    boards.forEach((board, i) => {
      board.position.set(-3.1 * side - 0.2, 0.8, zAt('work') - 13 - i * 13);
      board.rotation.y = 0.35;
      board.scale.setScalar(0.55 + 0.45 * side);
    });
  };
  addEventListener('resize', () => { resize(); place(); });
  resize();
  place();
  document.fonts.ready.then(place);

  // Reward for reaching the end: the drone turns gold and says hello.
  const bubble = document.getElementById('bubble');
  const tip = new THREE.Vector3();

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let p = 0;
  renderer.setAnimationLoop(ms => {
    const t = still ? 0 : ms / 1000;
    const max = document.documentElement.scrollHeight - innerHeight;
    const target = max > 0 ? scrollY / max : 0;
    p = still ? target : p + (target - p) * 0.07;

    if (p < 0.5) sky.lerpColors(dusk, blue, p * 2); else sky.lerpColors(blue, night, p * 2 - 1);
    scene.fog.color.copy(sky);
    starMat.opacity = Math.max(0, p * 2 - 0.8);

    const z = 9 - p * END;
    camera.position.set(Math.sin(p * 12) * 0.6, 1.4, z);
    name.visible = p < 0.08;
    bit.position.set(1.7 + Math.sin(t) * 0.3, -0.2 + Math.sin(t * 2) * 0.15, z - 6);
    bit.rotation.y = Math.sin(t * 0.7) * 0.4;
    halo.rotation.set(t, t * 0.6, 0);
    const done = p > 0.97;
    shell.color.set(done ? 0xffa23a : 0x35c6b0);
    if (done) {
      const side = Math.min(1, camera.aspect);
      bit.position.set(3.4 * side, 1.5 + Math.sin(t * 2) * 0.15, z - 7);
      bit.rotation.y = -0.25;
    }
    bubble.hidden = !done;
    if (done) {
      camera.updateMatrixWorld();
      tip.copy(bit.position).setY(bit.position.y + 0.9).project(camera);
      const half = bubble.offsetWidth / 2 + 8;
      bubble.style.left = Math.min(innerWidth - half, Math.max(half, (tip.x + 1) / 2 * innerWidth)) + 'px';
      bubble.style.top = (1 - tip.y) / 2 * innerHeight + 'px';
    }
    person.position.y = -1.6 + Math.sin(t * 2) * 0.03;
    arm.rotation.z = -0.5 + Math.sin(t * 5) * 0.3;
    chips.forEach((chip, i) => { chip.position.y = -0.4 + (i * 1.7) % 3.6 + Math.sin(t + i) * 0.12; });
    lanterns.forEach((l, i) => { l.position.y = (i * 1.7 + t * 0.8) % 14 - 1; });

    for (let i = 0; i < seaPos.count; i++) {
      seaPos.setZ(i, Math.sin(seaPos.getX(i) * 0.3 + t) * Math.cos(seaPos.getY(i) * 0.25 + t * 0.7) * 0.25);
    }
    seaPos.needsUpdate = true;
    animals(t, z, Math.min(1, camera.aspect), p > 0.97);
    renderer.render(scene, camera);
  });
}

// A cat that walks ahead, a flock of birds and leaping dolphins. Returns the per-frame update.
function addAnimals(scene, mesh, solid, glow) {
  const group = (parent = scene) => { const g = new THREE.Group(); parent.add(g); return g; };
  const ball = (r, mat, x, y, z, parent, sx = 1, sy = 1, sz = 1) => {
    const m = mesh(new THREE.SphereGeometry(r, 20, 14), mat, x, y, z, parent);
    m.scale.set(sx, sy, sz);
    return m;
  };
  const cone = (r, h, mat, x, y, z, parent) => mesh(new THREE.ConeGeometry(r, h, 8), mat, x, y, z, parent);

  // Cat: faces away from the camera, along -z
  const cat = group();
  const fur = solid(0xe88a3c), cream = solid(0xf6e3c4), dark = solid(0x1a120d);
  ball(0.34, fur, 0, 0.55, 0, cat, 0.95, 0.85, 1.5);
  const head = group(cat);
  head.position.set(0, 0.92, -0.52);
  ball(0.27, fur, 0, 0, 0, head);
  ball(0.13, cream, 0, -0.08, -0.2, head, 1.2, 0.8, 1);
  for (const x of [-0.16, 0.16]) {
    cone(0.09, 0.2, fur, x, 0.26, 0, head);
    ball(0.04, dark, x * 0.65, 0.04, -0.245, head);
  }
  const legs = [[-0.2, -0.3], [0.2, -0.3], [-0.2, 0.3], [0.2, 0.3]].map(([x, z]) => {
    const hip = group(cat);
    hip.position.set(x, 0.45, z);
    mesh(new THREE.CapsuleGeometry(0.085, 0.28, 4, 10), fur, 0, -0.23, 0, hip);
    ball(0.1, cream, 0, -0.42, -0.03, hip, 1, 0.6, 1.2);
    return hip;
  });
  const tail = []; // chain of joints, so the tail can curl
  let joint = group(cat);
  joint.position.set(0, 0.72, 0.46);
  for (let i = 0; i < 5; i++) {
    ball(0.09 - i * 0.008, i === 4 ? cream : fur, 0, 0.07, 0, joint, 1, 1.5, 1);
    tail.push(joint);
    const next = group(joint);
    next.position.y = 0.14;
    joint = next;
  }

  // Birds
  const feather = new THREE.MeshBasicMaterial({ color: 0xfdfbf5, side: THREE.DoubleSide });
  const wingShape = new THREE.BufferGeometry();
  wingShape.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.16, 0.85, 0, 0.1, 0, 0, 0.18], 3));
  const birds = Array.from({ length: 9 }, (_, i) => {
    const bird = group();
    ball(0.11, feather, 0, 0, 0, bird, 0.8, 0.8, 2.2);
    cone(0.05, 0.14, glow(0xffa23a), 0, 0, -0.3, bird).rotation.x = -Math.PI / 2;
    const wings = [1, -1].map(side => {
      const w = mesh(wingShape, feather, 0, 0, 0, bird);
      w.scale.x = side;
      return w;
    });
    bird.scale.setScalar(1.4);
    return { bird, wings, i };
  });

  // Dolphins: nose along +x, leaping over the water on both sides of the path
  const blue = solid(0x7fc4e8), belly = solid(0xdfe9f2);
  const dolphins = Array.from({ length: 6 }, (_, i) => {
    const d = group();
    ball(0.34, blue, 0, 0, 0, d, 2.6, 1, 0.85);
    ball(0.28, belly, 0.05, -0.1, 0, d, 2.5, 0.9, 0.9);
    cone(0.11, 0.45, blue, 0.98, -0.03, 0, d).rotation.z = -Math.PI / 2;
    cone(0.17, 0.42, blue, -0.05, 0.42, 0, d).rotation.z = 0.5;
    for (const z of [-0.2, 0.2]) cone(0.14, 0.45, blue, -0.98, 0, z, d).rotation.set(z * 4, 0, Math.PI / 2);
    for (const z of [-0.14, 0.14]) ball(0.04, dark, 0.66, 0.08, z * 1.7, d);
    d.scale.setScalar(1.45);
    return { d, i };
  });

  let lastZ = 0, stride = 0;
  return (t, camZ, side, done) => {
    stride += Math.abs(camZ - lastZ) * 3; // legs move with the distance travelled
    lastZ = camZ;
    const step = stride + t * 5;
    cat.position.set((done ? -3.2 : -1.35) * side, -1.6 + Math.abs(Math.sin(step)) * 0.05, camZ - 6.5);
    cat.rotation.y = done ? Math.PI * 0.85 : Math.sin(t * 0.6) * 0.12; // turns to face you at the end
    legs.forEach((leg, i) => { leg.rotation.x = done ? 0 : Math.sin(step + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5; });
    head.rotation.y = Math.sin(t * 0.9) * 0.35;
    tail.forEach((j, i) => { j.rotation.x = i === 0 ? 0.5 : -0.12; j.rotation.z = Math.sin(t * 2.5 - i * 0.6) * 0.22; });

    birds.forEach(({ bird, wings, i }) => {
      const a = t * 0.35 + i * 0.22;
      bird.position.set(Math.sin(a) * 7 * side + (i % 3) * 0.7, 4.6 + (i % 4) * 0.55 + Math.sin(t + i) * 0.3, camZ - 24 - (i % 5) * 1.8);
      bird.rotation.y = Math.cos(a) > 0 ? -Math.PI / 2 : Math.PI / 2;
      const flap = Math.sin(t * 8 + i) * 0.6;
      wings[0].rotation.z = flap;
      wings[1].rotation.z = -flap;
    });

    dolphins.forEach(({ d, i }) => {
      const dir = i % 2 ? -1 : 1;           // left or right of the path
      const k = (t * 0.33 + i * 0.37) % 1;  // progress through one leap
      const air = Math.sin(k * Math.PI);
      d.position.set(dir * (3.6 + (i % 3) * 0.8) * Math.max(0.6, side), -3.1 + air * 3.4, camZ - 11 - (i % 3) * 6 - k * 1.5);
      d.position.x += dir * (k - 0.5) * 2.4;
      d.rotation.set(0, dir > 0 ? 0.45 : Math.PI - 0.45, Math.cos(k * Math.PI) * 0.9, 'YXZ');
    });
  };
}
