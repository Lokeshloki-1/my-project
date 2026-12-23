// The dragon and the person, and what they do.
import * as THREE from './vendor/three.bundle.min.js';
import { dragon as makeDragon } from './dragon.js';

const load = name => new THREE.GLTFLoader().loadAsync(new URL(`models/${name}.glb`, import.meta.url).href).then(g => g.scene);
const wave = (t, speed, shift = 0) => Math.sin(t * speed + shift);

function rigged(root) {
  const bones = {}, rest = {};
  root.traverse(o => {
    if (o.isBone) { bones[o.name] = o; rest[o.name] = o.position.clone(); }
    if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; }
  });
  return { bones, rest };
}

export function personMaterials(root) {
  root.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m.normalMap) m.normalScale.set(0.9, 0.9);
    if (o.name === 'hair') { m.alphaTest = 0.42; m.alphaToCoverage = true; }
    if (['brows', 'lashes'].includes(o.name)) { m.depthWrite = false; o.castShadow = false; }
    if (o.name === 'skin') { // light bleeding softly through skin near the shadow edge
      m.onBeforeCompile = s => {
        s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          float rimGlow = pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 3.);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.10, .025, .012) * (1. + rimGlow * 2.);`);
      };
    }
  });
}

// The dragon's body, wings and fire live in dragon.js; this decides what it does on the page.
export async function dragon() {
  const SIZE = 1.25, pet = await makeDragon(), { root } = pet;
  root.scale.setScalar(SIZE);
  let wait = 1.6, pace = 0, aloft = 0, yaw = 0, turn = 0;
  const breathe = () => { if (!pet.busy()) { pet.breathe(); dispatchEvent(new Event('dragon-fire')); } };
  return {
    root, breathe, setView: pet.setView,
    // moved: metres travelled this frame, finale: 0..1 at the end of the way, lookX: where the viewer points
    update(t, dt, moved, finale, lookX) {
      const ease = k => 1 - Math.exp(-dt * k);
      pace += (Math.min(moved / Math.max(dt, 1e-3) / SIZE, 8) - pace) * ease(8);
      turn += ((root.rotation.y - yaw) / Math.max(dt, 1e-3) - turn) * ease(8); yaw = root.rotation.y;
      aloft = pace > 0.9 ? 0.7 : Math.max(0, aloft - dt); // take off when you scroll, land a moment after you stop
      if (finale > 0.9) { wait -= dt; if (wait < 0) { wait = 10; breathe(); } } else wait = 1.6;
      const fly = aloft > 0 ? 1 : 0;
      pet.update(t, dt, pace, fly, lookX * 0.6, turn, finale * 0.9);
    },
  };
}

export async function person() {
  const root = await load('person');
  personMaterials(root);
  const { bones: b, rest } = rigged(root);
  return {
    root,
    // Relaxed stance: breathing, shifting weight, glancing at the viewer. turn: angle towards the camera
    update(t, turn) {
      const shift = wave(t, 0.45), breath = wave(t, 1.5);
      b.pelvis.position.x = rest.pelvis.x + shift * 0.012;
      b.pelvis.rotation.set(0, shift * 0.02, shift * 0.012);
      b.thigh_l.rotation.set(0.01, 0, -0.055 - shift * 0.016);
      b.thigh_r.rotation.set(-0.02, 0, 0.055 - shift * 0.016);
      b.foot_l.rotation.z = 0.045; b.foot_r.rotation.z = -0.045;
      b.spine_01.rotation.set(0.01, turn * 0.1, -shift * 0.012);
      b.spine_03.rotation.set(-0.015 - breath * 0.008, turn * 0.12, 0);
      b.neck_01.rotation.set(0.02, turn * 0.25, 0);
      b.head.rotation.set(0.02 + wave(t, 0.37) * 0.03, turn * 0.4 + wave(t, 0.29) * 0.06, wave(t, 0.33) * 0.02);
      [['l', 1], ['r', -1]].forEach(([s, k]) => {
        b['clavicle_' + s].rotation.z = -k * 0.1 + k * breath * 0.006;
        b['upperarm_' + s].rotation.set(0.05 + wave(t, 0.7, k) * 0.015, 0, -k * (0.52 + breath * 0.006));
        b['lowerarm_' + s].rotation.set(-0.24, 0, -k * 0.26);
        b['hand_' + s].rotation.set(-0.05, 0, -k * 0.06);
      });
    },
  };
}
