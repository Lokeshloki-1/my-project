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
  const sea = mesh(new THREE.PlaneGeometry(600, 900, 60, 90), new THREE.MeshStandardMaterial({ color: 0x1565a8, roughness: 0.35, metalness: 0.1, flatShading: true }), 0, -2.2, -END / 2);
  sea.rotation.x = -Math.PI / 2;
  const seaPos = sea.geometry.attributes.position;

  // Stepping stones and hexagon gates
  const stone = new THREE.CylinderGeometry(1.5, 1.7, 0.4, 6);
  const stoneMat = solid(0xd9d3c7);
  for (let z = 6; z > -END - 10; z -= 4) mesh(stone, stoneMat, 0, -1.8, z);
  const frame = new THREE.TorusGeometry(5, 0.28, 8, 6);
  const trim = new THREE.TorusGeometry(4.6, 0.06, 6, 6);
  const frameMat = solid(0x2b2f4a), trimMat = glow(0xffb36b);
  for (let i = 1; i < GATES; i++) {
    mesh(frame, frameMat, 0, 1.6, -i * GAP);
    mesh(trim, trimMat, 0, 1.6, -i * GAP + 0.1);
  }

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

  const dusk = new THREE.Color(0xe8927c), blue = new THREE.Color(0x4a6fa5), night = new THREE.Color(0x070b1f);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 78 : 60;
    camera.updateProjectionMatrix();
    // Keep the whole name on screen on narrow phones (it sits 13 units from the camera).
    name.scale.setScalar(Math.min(1, 26 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect * 0.92 / 18));
  };
  addEventListener('resize', resize);
  resize();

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
    lanterns.forEach((l, i) => { l.position.y = (i * 1.7 + t * 0.8) % 14 - 1; });

    for (let i = 0; i < seaPos.count; i++) {
      seaPos.setZ(i, Math.sin(seaPos.getX(i) * 0.3 + t) * Math.cos(seaPos.getY(i) * 0.25 + t * 0.7) * 0.25);
    }
    seaPos.needsUpdate = true;
    renderer.render(scene, camera);
  });
}
