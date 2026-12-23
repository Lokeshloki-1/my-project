// The view from the train door. One photo per station; the closer the ground, the faster it runs past,
// with real motion blur. Photos change behind a tunnel or a passing train.
// [photo, height of the line where standing things meet the ground, how fast the ground runs, vertical anchor, light]
const SCENES = [
  ['palms', .60, .5, .5, 1], ['paddy', .56, .5, .6, 1], ['backwater', .53, .42, .5, 1], ['tea', .80, .5, .5, 1],
  ['hills', .82, .5, .6, 1], ['valley', .64, .5, .5, .95], ['sunset', .52, .5, .5, 1], ['dusk', .9, .3, .7, .9],
];
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D photo; uniform vec2 size; uniform vec4 fit; // fit = photo width, photo height, top, ground line, in screen heights
uniform int N; uniform float s, home, v, leg, run, light, night, kind; out vec4 o;
float h(float n) { return fract(sin(n * 127.1) * 43758.5); }
vec3 lin(float r, float g, float b) { return pow(vec3(r, g, b), vec3(2.2)); } // colours are mixed as light, not as screen values
float n1(float x) { float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.), f * f * (3. - 2. * f)); }
void main() {
  vec2 p = vec2(gl_FragCoord.x - size.x * .5, size.y - gl_FragCoord.y) / size.y;
  float ground = max(p.y - fit.w, 0.), rate = .012 + run * ground, shut = v / 48.; // shutter open for 1/48 s
  float j = h(p.x * 91.7 + p.y * 313.3); vec3 sum = vec3(0);
  for (int i = 0; i < N; i++) {
    float t = s + (float(i) + j - float(N) * .5) / float(N) * shut, d = t - home;
    vec3 c = texture(photo, vec2(.5 + (p.x + d * rate) / fit.x, clamp((p.y - fit.z) / fit.y, .002, .998))).rgb * light;
    // trackside grass
    float x = p.x + t * .8, top = .93 - .045 * n1(x * 5.) - .03 * n1(x * 23.);
    if (p.y > top) c = texture(photo, vec2(x * .7, .93 + .05 * n1(x * 9.))).rgb * light * mix(.55, .25, (p.y - top) * 9.);
    // poles and wires, one pole every 4 screen heights, never in front of a station board
    x = p.x + t; float cell = fract(x / 4. + .5) * 4. - 2., pole = floor(x / 4. + .5), dark = .02 * light;
    float sag = cell * cell * .012;
    float px = 1. / size.y; c = mix(c, vec3(dark), .85 * max(smoothstep(px, 0., abs(p.y - .085 - sag) - .0009), smoothstep(px, 0., abs(p.y - .15 - sag * .35) - .0006)));
    if (abs(cell - 1.99) < .02 || abs(cell + 1.99) < .02) c = vec3(dark) * (1. + .8 * step(cell, 0.));
    // half way between stations: a tunnel, or a train going the other way
    float m = (floor(t / leg) + .5) * leg, q = p.x + t - m;
    if (kind < .5) {
      if (abs(q) < 3.2) {
        float edge = smoothstep(3.2, 2.6, abs(q)), lamp = fract(q / 1.3) - .5;
        c = mix(lin(.42, .39, .35) * light * (.6 + .5 * n1(q * 40. + floor(p.y * 14.) * 7.)), vec3(.0015), edge);
        c += vec3(1., .5, .16) * (.012 / (.02 + 30. * (lamp * lamp * .4 + (p.y - .3) * (p.y - .3)))) * edge * .8;
      }
    } else {
      q = p.x + (t - m) * 1.9;
      if (abs(q) < 3.6 && t > 0.) {
        float win = fract(q / .34), car = abs(fract(q / 2.4) - .5);
        c = lin(.13, .27, .52) * light;
        if (p.y > .27 && p.y < .33) c = lin(.8, .74, .58) * light;
        if (p.y > .36 && p.y < .58) c = win > .2 && win < .8 ? mix(lin(.16, .19, .22), lin(1., .8, .5), night * .8 + .08) : c * 1.1;
        if (car > .485 || p.y > .88) c = vec3(.004);
        c *= .75 + .35 * smoothstep(.9, .1, p.y);
      }
    }
    sum += c;
  }
  sum /= float(N);
  sum *= 1. - .28 * dot(p - vec2(0, .5), p - vec2(0, .5)); // the doorway is a little darker at the sides
  o = vec4(pow(sum, vec3(1. / 2.2)) + (j - .5) / 255., 1);
}`;

export async function view(canvas, LEG, count) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
  if (!gl) throw Error('no WebGL 2');
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.;gl_Position=vec4(p,0,1);}'], [gl.FRAGMENT_SHADER, FRAG]]) {
    const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  const u = Object.fromEntries(['N', 'size', 'fit', 's', 'home', 'v', 'leg', 'run', 'light', 'night', 'kind'].map(n => [n, gl.getUniformLocation(prog, n)]));
  // More or fewer stations than photos: go round again, but always end at dusk
  const scenes = Array.from({ length: count }, (_, i) => i === count - 1 ? SCENES.at(-1) : SCENES[i % (SCENES.length - 1)]), tex = {};
  const load = async name => {
    if (tex[name]) return;
    const img = new Image(); img.src = new URL(`photos/${name}.webp`, import.meta.url); await img.decode();
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    tex[name] = { t, ratio: img.width / img.height };
  };
  await load(scenes[0][0]);
  [...new Set(scenes.map(x => x[0]))].reduce((p, n) => p.then(() => load(n)), Promise.resolve()).catch(e => console.warn('A photo is missing:', e));

  let W, H, q = Math.min(devicePixelRatio || 1, 1.5), slow = 0, before = 0;
  const size = () => { W = canvas.width = innerWidth * q; H = canvas.height = innerHeight * q; gl.viewport(0, 0, W, H); };
  size(); addEventListener('resize', size);
  let last = scenes[0];
  return (s, v, jolt) => {
    // Slow device: draw fewer pixels
    const now = performance.now(), ms = now - before; before = now;
    if (Math.abs(v) > 1 && ms < 200) { slow = slow * .95 + ms * .05; if (slow > 26 && q > .6) { q *= .8; slow = 0; size(); } }
    gl.uniform1i(u.N, Math.abs(v) < .02 ? 1 : 10);
    const i = Math.max(0, Math.min(count - 1, Math.round(s / LEG))), want = scenes[i], scene = tex[want[0]] ? (last = want) : last;
    const [name, line, run, anchor, light] = scene, { t, ratio } = tex[name], h = Math.max(1.04, W / H / ratio * 1.02), top = (1 - h) * anchor;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform2f(u.size, W, H); gl.uniform4f(u.fit, ratio * h, h, top + jolt, top + line * h);
    for (const [k, val] of Object.entries({ s, home: i * LEG, v, leg: LEG, run, light, night: i / (count - 1) > .8 ? 1 : 0, kind: Math.floor(s / LEG) & 1 })) gl.uniform1f(u[k], val);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
