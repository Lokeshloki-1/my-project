// The two skinned models and the way they move.
import * as THREE from './vendor/three.bundle.min.js';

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

// Wrinkled hide, projected from three sides in the rest pose so it sticks to the moving body.
export function hideMaterial(root, map) {
  root.traverse(o => {
    if (!o.isMesh || o.name !== 'skin') return;
    o.material.onBeforeCompile = s => {
      s.uniforms.uHide = { value: map };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest, vRestN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vRestN = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uHide; varying vec3 vRest, vRestN;
        vec3 hideFrom(vec2 uv, vec3 N, float amount, inout float fold) {
          vec3 n = texture2D(uHide, uv).xyz * 2. - 1.; fold += amount * (1. - n.z);
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
          vec3 a = cross(q1, N), b = cross(N, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
          float d = max(dot(T, T), dot(B, B)), k = d == 0. ? 0. : inversesqrt(d);
          return (T * n.x + B * n.y) * k * amount; }`)
        .replace('#include <normal_fragment_maps>', `
          vec3 side = pow(abs(normalize(vRestN)), vec3(4.)); side /= side.x + side.y + side.z;
          float fold = 0.; vec3 bend = vec3(0.);
          for (int i = 0; i < 2; i++) { float f = i == 0 ? 3.6 : 11., a = i == 0 ? 1. : .55;
            bend += hideFrom(vRest.zy * f, normal, side.x * a, fold) + hideFrom(vRest.xz * f + .3, normal, side.y * a, fold) + hideFrom(vRest.xy * f + .6, normal, side.z * a, fold); }
          normal = normalize(normal + bend * .62);
          diffuseColor.rgb *= clamp(1.08 - fold * .95, .45, 1.08);`);
    };
  });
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

export async function elephant() {
  const [root, map] = await Promise.all([load('elephant'), new THREE.TextureLoader().loadAsync(new URL('textures/hide-normal.webp', import.meta.url).href)]);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  hideMaterial(root, map);
  const { bones: b, rest } = rigged(root);
  let phase = 0, go = 0, call = 0, raise = 0;
  return {
    root,
    trumpet() { if (call <= 0) call = 1; },
    // moved: body lengths travelled this frame, salute: 0..1 trunk raised at the end, lookX: where the viewer points
    update(t, dt, moved, salute, lookX) {
      const pace = Math.min(moved / Math.max(dt, 1e-3), 2.6); // elephants amble, they never gallop
      go += (Math.min(1, pace / 0.8) - go) * (1 - Math.exp(-dt * 6));
      phase += pace * dt * 0.85 * Math.PI * 2;
      call = Math.max(0, call - dt * 0.42);
      raise += (Math.max(salute, Math.sin(call * Math.PI)) - raise) * (1 - Math.exp(-dt * 4));
      const still = 1 - go;
      // Walk: hind foot, then the front foot of the same side, a quarter step apart
      [['hindL', 0], ['foreL', 0.25], ['hindR', 0.5], ['foreR', 0.75]].forEach(([leg, shift]) => {
        const a = phase + shift * Math.PI * 2, lift = Math.max(0, Math.cos(a)) * go; // foot swings forward while lifted
        b[leg + 0].rotation.x = -Math.sin(a) * 0.36 * go - (leg[0] === 'h' ? 0.16 : 0.1) * lift;
        b[leg + 1].rotation.x = lift * (leg[0] === 'h' ? 0.55 : 0.72) + 0.04 * go;
        b[leg + 2].rotation.x = lift * 0.3;
      });
      b.body.position.y = rest.body.y + Math.cos(phase * 2) * 0.008 * go - 0.012 * go;
      b.body.rotation.set(Math.sin(phase * 2) * 0.012 * go, Math.sin(phase) * 0.03 * go, Math.sin(phase) * 0.032 * go + wave(t, 0.55) * 0.012 * still);
      b.body.scale.set(1 + wave(t, 1.7) * 0.006, 1 + wave(t, 1.7) * 0.004, 1);
      b.neck.rotation.set(Math.sin(phase * 2 + 0.8) * 0.035 * go - raise * 0.16, lookX * 0.22 * still + wave(t, 0.41) * 0.05, 0);
      b.head.rotation.set(wave(t, 0.8) * 0.025 - raise * 0.14, lookX * 0.2 * still + wave(t, 0.63, 1) * 0.05, wave(t, 0.5) * 0.03);
      const flap = Math.max(0, wave(t, 0.9)) * 0.28 * (0.6 + 0.4 * wave(t, 3.1)) + raise * 0.5 + 0.12 * go * (1 + Math.sin(phase * 2));
      b.earL.rotation.set(0, 0.12 - flap, wave(t, 1.3) * 0.03);
      b.earR.rotation.set(0, -0.12 + flap, wave(t, 1.3) * 0.03);
      for (let i = 0; i < 8; i++) {
        const along = i / 7;
        b['trunk' + i].rotation.set(
          -raise * (i < 2 ? 0.62 : i < 5 ? 0.3 : 0.12) + (1 - raise) * (wave(t, 0.8, -i * 0.5) * 0.05 * (0.4 + along) + Math.sin(phase - i * 0.4) * 0.04 * go - along * 0.05), 0,
          wave(t, 0.62, -i * 0.45) * 0.075 * (0.3 + along) + Math.sin(phase * 1 - i * 0.4) * 0.05 * go);
      }
      for (let i = 0; i < 3; i++) b['tail' + i].rotation.set(0.06, 0, wave(t, 1.6, -i * 0.7) * 0.2);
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
