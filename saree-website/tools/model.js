// Draws a woman wearing a Nivi-draped saree. Each piece of cloth is a sheet between two curved edges,
// shaded with the same weave as the live silk. Used by tools/make-pictures.mjs.
import { WEAVE, rgb } from '/js/silk.js'
export const W = 640, H = 1420
const K = 2 // supersampling
const FRAG = WEAVE + `
varying vec2 v; uniform vec4 uF; uniform vec4 uT; uniform vec4 uO; uniform vec3 uSkin; uniform vec2 uLen;
// uF: fold count, fold depth, roundness, kind(0 cloth 1 skin)   uT: texture ox, oy, sx, sy
// uO: border at u=0, border at u=1, fold bend, fold fan
float F(vec2 q){float w=fbm(vec2(q.x*2.+uSeed*9.,q.y*1.3+uSeed));
  float a=(q.x+uO.z*sin(q.y*2.6+.4)*.12)*uF.x*6.2831+w*uF.x*1.1;
  float h=.6*sin(a)+.25*sin(a*2.13+w*4.)+.1*sin(a*4.7+w*7.);
  return h*mix(1.,smoothstep(0.,.9,q.y)*.75+.35,uO.w);}
void main(){float E=.003;float h=F(v);float gx=(F(v+vec2(E,0))-h)/E,gy=(F(v+vec2(0,E))-h)/E;
  vec3 n=normalize(vec3(-gx*uF.y*.035+(v.x-.5)*2.*uF.z,gy*uF.y*.035*uLen.x/uLen.y,1.));
  vec3 L=normalize(vec3(-.5,.42,.8)),Hv=normalize(L+vec3(0,0,1));float df=max(dot(n,L),0.),sp=max(dot(n,Hv),0.);
  float rim=pow(1.-n.z,3.);vec3 col;
  if(uF.w>.5){col=uSkin*(.44+.72*df);col+=vec3(.5,.14,.07)*(1.-df)*.16;col+=vec3(1.,.8,.65)*pow(sp,18.)*.13;col+=vec3(1.,.4,.3)*rim*.12;}
  else{float e=.0016;
    vec2 p=vec2(v.x*uLen.x+gx*uF.y*.0004,(1.-v.y)*uLen.y)*uT.zw+uT.xy;
    float bw=uStyle[0].y;vec2 t=p;
    vec4 c;
    if(uO.x>0.&&v.x*uLen.x<uO.x)c=weave(vec2(v.y*uLen.y*1.4,v.x*uLen.x/uO.x*bw*.99),uBody[0],uSecond[0],uBorder[0],uZari[0],uStyle[0],e*3.);
    else if(uO.y>0.&&(1.-v.x)*uLen.x<uO.y)c=weave(vec2(v.y*uLen.y*1.4,(1.-v.x)*uLen.x/uO.y*bw*.99),uBody[0],uSecond[0],uBorder[0],uZari[0],uStyle[0],e*3.);
    else c=weave(t,uBody[0],uSecond[0],uBorder[0],uZari[0],uStyle[0],e*1.5);
    float m=noise(gl_FragCoord.xy*.7);vec3 metal=uZari[0]*(.78+.3*m);c.rgb=mix(c.rgb,c.rgb*.05+metal*.93,c.a*.94);
    float occ=mix(.4,1.08,smoothstep(-.8,.5,h));occ=mix(1.,occ,min(uF.y,1.));
    col=c.rgb*(.2+1.1*df)*occ*(.94+.12*m)+mix(c.rgb+.05,uZari[0]*1.3,c.a)*pow(sp,22.)*mix(.32,.7,c.a)*occ+c.rgb*rim*.4;}
  gl_FragColor=vec4(clamp(col,0.,1.),1.);}`

// Catmull-Rom through points
const curve = (pts, t) => {
  const n = pts.length - 1, x = Math.min(t * n, n - 1e-6), i = Math.floor(x), f = x - i
  const g = k => pts[Math.max(0, Math.min(n, k))], [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]
  return [0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f))
}

export class Model {
  constructor() {
    const c = this.glc = document.createElement('canvas'); c.width = W * K; c.height = H * K
    const gl = this.gl = c.getContext('webgl', { antialias: true, alpha: true, preserveDrawingBuffer: true })
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o }
    const p = this.p = gl.createProgram()
    gl.attachShader(p, sh(gl.VERTEX_SHADER, `attribute vec2 a,b;varying vec2 v;void main(){v=b;gl_Position=vec4(a.x/${W}.*2.-1.,1.-a.y/${H}.*2.,0,1);}`))
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); gl.useProgram(p)
    this.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf)
    for (const [n, o] of [['a', 0], ['b', 8]]) { const l = gl.getAttribLocation(p, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 16, o) }
    gl.viewport(0, 0, c.width, c.height)
    this.out = document.createElement('canvas'); this.out.width = W * K; this.out.height = H * K
    this.g = this.out.getContext('2d')
  }
  sheet(L, R, o = {}) {
    const { gl, p, g } = this, U = n => gl.getUniformLocation(p, n), N = 90, M = 60, V = []
    const P = (u, v) => { const l = curve(L, v), r = curve(R, v), hem = v > .98 && o.hem ? Math.sin(u * o.hem * 6.283 + 1) * 5 : 0
      const b = (o.bulge || 0) * Math.sin(u * Math.PI); return [l[0] + (r[0] - l[0]) * u, l[1] + (r[1] - l[1]) * u + b + hem, u, v] }
    for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const a = P(i / M, j / N), b = P((i + 1) / M, j / N), c = P(i / M, (j + 1) / N), d = P((i + 1) / M, (j + 1) / N); V.push(...a, ...b, ...c, ...b, ...d, ...c) }
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STREAM_DRAW)
    const w = { ...this.w, ...o.weave }
    for (const [n, k] of [['uBody', 'body'], ['uSecond', 'second'], ['uBorder', 'border'], ['uZari', 'zari']]) gl.uniform3fv(U(n), [...rgb(w[k]), ...rgb(w[k])])
    gl.uniform3fv(U('uStyle'), [w.motif, w.borderW, w.scale, w.motif, w.borderW, w.scale])
    gl.uniform1f(U('uSeed'), o.seed || .3); gl.uniform4f(U('uF'), o.folds || 0, o.depth || 0, o.round || 0, o.skin ? 1 : 0)
    gl.uniform4f(U('uT'), ...(o.tex || [0, 0, 1, 1])); gl.uniform4f(U('uO'), o.b0 || 0, o.b1 || 0, o.bend || 0, o.fan || 0)
    gl.uniform3fv(U('uSkin'), rgb(this.skin)); gl.uniform2f(U('uLen'), ...(o.len || [1, 1]))
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, V.length / 4)
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0)
    if (o.shadow !== 0) { g.globalCompositeOperation = 'source-atop'; g.shadowColor = 'rgba(25,2,6,.6)'; g.shadowBlur = (o.shadow || 12) * K; g.shadowOffsetX = 3 * K; g.shadowOffsetY = 4 * K; g.drawImage(this.glc, 0, 0); g.shadowColor = 'transparent' }
    g.globalCompositeOperation = o.behind ? 'destination-over' : 'source-over'; g.drawImage(this.glc, 0, 0); g.restore()
  }
  path(d, fill, o = {}) { const { g } = this, p = new Path2D(d); g.save(); if (o.blur) g.filter = `blur(${o.blur * K}px)`; g.globalAlpha = o.a ?? 1; if (o.clip) g.clip(new Path2D(o.clip))
    if (fill) { g.fillStyle = fill; g.fill(p) } if (o.stroke) { g.strokeStyle = o.stroke; g.lineWidth = o.w || 1; g.lineCap = g.lineJoin = 'round'; g.stroke(p) } g.restore() }
  dot(x, y, r, c, o) { this.path(`M${x - r},${y}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`, c, o) }
  grad(x0, y0, x1, y1, ...s) { const q = this.g.createLinearGradient(x0, y0, x1, y1); s.forEach((c, i) => q.addColorStop(i / (s.length - 1), c)); return q }
  rgrad(x, y, r, ...s) { const q = this.g.createRadialGradient(x, y, 0, x, y, r); s.forEach((c, i) => q.addColorStop(i / (s.length - 1), c)); return q }

  draw(weave) {
    this.w = { ...weave, borderW: Math.max(.15, weave.borderW * .8) }; this.skin = '#c98a62'
    const g = this.g; g.setTransform(K, 0, 0, K, 0, 0); g.clearRect(0, 0, W, H)
    const blouse = { body: weave.border, second: weave.border, border: weave.border, motif: 0 }
    // hair behind the neck and the plait
    this.path('M262,88 C236,120 238,190 256,226 C276,246 344,246 362,226 C382,190 380,120 356,88 Z', '#160b0b')
    // pallu falling behind her left shoulder
    this.sheet([[366, 292], [392, 420], [402, 600], [398, 800], [388, 1010]], [[414, 286], [462, 420], [492, 600], [508, 800], [520, 996]],
      { folds: 3, depth: 1.3, round: .3, len: [.34, 1.5], tex: [.2, 0, 1.6, 1], b1: .06, hem: 3, seed: .7, fan: .5 })
    // neck, chest
    this.sheet([[273, 185], [274, 226], [264, 250], [232, 266], [226, 330]], [[331, 185], [331, 226], [343, 250], [376, 266], [382, 330]], { skin: 1, round: .5, shadow: 0 })
    // midriff
    this.sheet([[222, 440], [231, 505], [226, 570]], [[384, 440], [374, 505], [384, 570]], { skin: 1, round: .55, shadow: 0 })
    // her left arm (viewer right), hanging in front of the pallu
    this.sheet([[380, 380], [398, 460], [410, 560], [414, 650]], [[428, 372], [443, 460], [446, 560], [438, 650]], { skin: 1, round: .8, shadow: 9 })
    this.hand(426, 648, 1)
    // blouse
    this.sheet([[232, 268], [214, 320], [212, 380], [221, 440], [226, 472]], [[380, 268], [398, 320], [400, 380], [391, 440], [384, 472]], { weave: blouse, folds: 1.2, depth: .35, round: .6, len: [.4, .4], tex: [0, .6, 1, 1] })
    // neckline cut
    this.path('M246,262 C250,318 276,346 304,346 C332,346 356,318 362,262 C340,268 330,244 331,226 L274,226 C276,246 268,264 246,262Z', this.grad(250, 230, 350, 345, '#d29a70', '#c2825a', '#a9683f'))
    this.path('M246,262 C250,318 276,346 304,346 C332,346 356,318 362,262', null, { stroke: weave.zari, w: 3.4 })
    this.path('M276,212 C284,238 322,238 331,210 L331,232 C322,252 286,252 274,232Z', '#6e3a20', { a: .5, blur: 5 }) // chin shadow
    this.path('M274,268 C284,276 294,280 299,281 M336,268 C326,276 316,280 309,281', null, { stroke: '#9a5c38', w: 2, a: .5, blur: 1.2 })
    // sleeves
    const sl = { weave: blouse, folds: 1, depth: .4, round: .85, len: [.12, .3], tex: [0, .6, 1, 1] }
    this.sheet([[362, 263], [376, 310], [386, 380], [394, 446]], [[376, 263], [410, 284], [430, 330], [437, 390], [441, 440]], sl)
    // skirt, then the front pleats
    this.sheet([[228, 556], [192, 640], [180, 760], [188, 940], [184, 1160], [146, 1366]], [[384, 556], [420, 640], [430, 760], [420, 940], [430, 1160], [470, 1366]],
      { folds: 2.2, depth: 1.1, round: .75, len: [.62, 1.75], tex: [.1, 0, 1, 1], bend: 2.5, bulge: 6, hem: 3, seed: .5, fan: .6 })
    this.sheet([[292, 566], [284, 700], [272, 900], [256, 1130], [238, 1376]], [[344, 566], [352, 700], [366, 900], [386, 1130], [404, 1378]],
      { folds: 5, depth: 1.9, round: .25, len: [.6, 1.75], tex: [.5, 0, 1, 1], hem: 5, seed: .1, bulge: 4, fan: 1, shadow: 16 })
    // tuck at the waist
    this.sheet([[224, 548], [222, 582]], [[388, 542], [390, 576]], { folds: 1, depth: .3, round: .6, len: [.6, .05], tex: [0, .6, 1, 1], weave: { motif: 0 }, bulge: 10, shadow: 6 })
    // the cloth across her chest, from right hip to left shoulder
    this.sheet([[212, 606], [224, 548], [252, 470], [290, 390], [336, 318], [366, 270]], [[262, 640], [340, 612], [390, 548], [402, 440], [412, 350], [420, 282]],
      { folds: 3.2, depth: 1.25, round: .45, len: [.42, 1], tex: [.3, .5, 1, 1], b0: .085, seed: .9, bend: -1, shadow: 16 })
    // her right arm (viewer left) in front
    this.sheet([[186, 440], [180, 500], [176, 580], [182, 668]], [[222, 440], [221, 500], [212, 580], [204, 668]], { skin: 1, round: .85, shadow: 12 })
    this.hand(192, 664, -1)
    this.sheet([[236, 263], [204, 282], [187, 330], [182, 390], [182, 448]], [[250, 268], [244, 310], [235, 350], [229, 400], [226, 452]], { ...sl, shadow: 10 })
    for (const [x0, y0, x1, y1] of [[182, 447, 226, 451], [394, 445, 441, 439]]) for (const d of [0, -5, -13]) this.path(`M${x0},${y0 + d} Q${(x0 + x1) / 2},${y0 + d + 8} ${x1},${y1 + d}`, null, { stroke: weave.zari, w: d ? 2 : 4 })
    // bangles
    for (const [x0, x1, y] of [[181, 208, 636], [413, 442, 622]]) for (let i = 0; i < 5; i++) this.path(`M${x0},${y + i * 6} Q${(x0 + x1) / 2},${y + 7 + i * 6} ${x1},${y + i * 6}`, null, { stroke: i % 2 ? weave.border : '#e2b052', w: 4 })
    this.head(weave)
  }
  hand(x, y, s) {
    const g = this.g; g.save(); g.translate(x, y); g.scale(s, 1)
    const sk = this.grad(-14, 0, 14, 60, '#cf9268', '#b87750', '#9d5f3b')
    this.path('M-11,-3 C-14,12 -15,22 -13,36 C-12,52 -9,66 -5,74 C-2,78 1,75 1,70 C4,79 8,77 8,69 C11,73 14,69 13,62 C13,44 14,26 12,10 L11,-3Z', sk)
    this.path('M-12,14 C-20,24 -22,38 -19,50 C-17,55 -13,53 -13,48 C-14,40 -11,32 -8,26Z', sk)
    this.path('M-4,44 C-4,54 -3,62 -1,68 M4,44 C5,54 5,60 6,67', null, { stroke: '#7d4628', w: 1.2, a: .6 }); g.restore()
  }
  head(weave) {
    const g = this.g, z = '#e6b658'; g.save(); g.translate(303, 140); g.rotate(-.045); g.translate(-303, -140)
    // ears
    this.path('M249,140 C241,136 243,164 253,166Z M357,140 C365,136 363,164 353,166Z', '#b67750')
    const face = 'M250,118 C250,84 274,66 303,66 C332,66 356,84 356,118 C357,150 350,176 335,196 C324,210 313,217 303,217 C293,217 282,210 271,196 C256,176 249,150 250,118Z'
    this.path(face, this.rgrad(290, 130, 100, '#dba47c', '#cf946a', '#a8683f'))
    const sh = (d, c, a, b) => this.path(d, c, { a, blur: b, clip: face })
    sh('M356,100 C340,130 344,176 312,214 L362,220 Z', '#7d3f22', .38, 8); sh('M250,100 C262,130 260,176 280,206 L244,210Z', '#7d3f22', .2, 7)
    sh('M262,160 a16,11 0 1,0 32,0a16,11 0 1,0 -32,0 M314,160 a16,11 0 1,0 32,0a16,11 0 1,0 -32,0', '#d8604a', .24, 7) // cheeks
    sh('M298,120 C296,140 295,152 293,160 C299,166 308,166 313,160 C311,150 309,138 309,120Z', '#f0c39d', .5, 4); sh('M311,126 C313,146 316,156 315,163 L308,166Z', '#8a4a2a', .35, 2.5)
    sh('M266,132 C272,122 288,122 294,133 Z M312,133 C318,122 334,122 340,132Z', '#7a3c22', .32, 3)
    // eyes
    for (const s of [-1, 1]) { g.save(); g.translate(303 + s * 24, 137); g.scale(s, 1)
      this.path('M-12,2 C-7,-6 5,-7 13,-1 C7,5 -5,6 -12,2Z', '#f7efe8')
      this.dot(.5, -.4, 5.1, '#2b130a', { clip: 'M-12,2 C-7,-6 5,-7 13,-1 C7,5 -5,6 -12,2Z' }); this.dot(-1.2 * s, -2.2, 1.3, '#fff')
      this.path('M-12.5,2.4 C-7,-6.4 5,-7.6 15.5,-2.6', null, { stroke: '#120706', w: 2.6 }); this.path('M-10,3.4 C-4,6.4 6,5.6 13,-.6', null, { stroke: '#2a1210', w: 1.1 })
      this.path('M-10,-7.6 C-4,-11.6 6,-12 13,-7.4', null, { stroke: '#8a4c2e', w: 1, a: .7 })
      this.path('M-13,-14 C-5,-20.5 7,-21 17,-13.6 C7,-17.4 -4,-17 -13,-14Z', '#1d0d09', { stroke: '#1d0d09', w: 1.3 }); g.restore() }
    // nose, mouth
    this.path('M294,163 C297,166.5 299,165 303,166.6 C307,165 309,166.5 312,163', null, { stroke: '#8c4a2c', w: 1.5, a: .85 }); this.dot(293, 160.5, 1.7, z)
    this.path('M286,182 C294,178.6 299,177.6 303,179.4 C307,177.6 312,178.6 320,182 C312,184 294,184 286,182Z', '#a02a35')
    this.path('M288,182.6 C296,184.4 310,184.4 318,182.6 C313,189 293,189 288,182.6Z', '#fff4ee')
    this.path('M286,182 C294,188.5 312,188.5 320,182 C315,195.5 291,195.5 286,182Z', '#bd3a43'); this.path('M296,191 C301,192.6 306,192.6 310,191', null, { stroke: '#f3a49c', w: 1.6, a: .7 })
    this.path('M283,180.6 l-2,-1.6 M323,180.6 l2,-1.6', null, { stroke: '#8c4a2c', w: 1.4, a: .6 })
    this.dot(303, 117, 4, '#a5101f')
    // hair: centre parting, drawn back
    const hair = 'M303,74 C284,78 262,94 255,122 C252,134 251,146 249,156 C236,132 234,96 254,70 C270,48 336,48 352,70 C372,96 370,132 357,156 C355,146 354,134 351,122 C344,94 322,78 303,74Z'
    this.path(hair, this.grad(250, 50, 360, 160, '#2d1816', '#1a0c0b', '#0d0505'))
    for (let i = 0; i < 13; i++) for (const s of [-1, 1]) this.path(`M${303 + s},${66 + i * .7} C${303 + s * (18 + i * 2)},${60 + i * 2} ${303 + s * (40 + i)},${72 + i * 3} ${303 + s * (52 + i * .4)},${104 + i * 3.6}`, null, { stroke: i % 3 ? '#0b0404' : '#5a332a', w: .9, a: .55, clip: hair })
    this.path('M303,56 L303,75', null, { stroke: '#8a5338', w: 1.5, a: .7 })
    // jasmine in the hair
    let r = 5; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647
    for (const s of [-1, 1]) for (let i = 0; i < 20; i++) { const t = i / 19, x = 303 + s * (60 + Math.sin(t * 3.1) * 7 + rnd() * 6), y = 108 + t * 92 + rnd() * 5; this.dot(x, y, 4.4, '#e9dfcc'); this.dot(x - 1, y - 1, 3, '#fffdf6') }
    // forehead jewel and earrings
    this.path('M303,70 L303,92', null, { stroke: z, w: 2 }); this.dot(303, 95, 4.6, z); this.dot(303, 95, 2.2, '#b0122a')
    for (const x of [248, 358]) { this.dot(x, 165, 5, z); this.dot(x, 165, 2.2, '#b0122a'); this.path(`M${x - 8},184 C${x - 8},172 ${x + 8},172 ${x + 8},184Z`, this.grad(x - 8, 0, x + 8, 0, '#f7d98d', '#c48a2c')); for (let i = -2; i < 3; i++) this.dot(x + i * 3.6, 187, 1.7, '#fff3d0') }
    g.restore()
    // necklaces
    const chain = (d, n, r0, c) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('d', d); const T = e.getTotalLength(); for (let i = 0; i <= n; i++) { const p = e.getPointAtLength(T * i / n); this.dot(p.x + .8, p.y + 1.6, r0, '#5a2a14', { a: .45 }); this.dot(p.x, p.y, r0, c); this.dot(p.x - r0 * .3, p.y - r0 * .3, r0 * .4, '#fff0c4') } }
    chain('M273,236 C280,268 326,268 332,236', 26, 3, z); chain('M262,250 C270,316 336,316 344,250', 38, 3.3, z)
    this.dot(303, 306, 8, z); this.dot(303, 306, 4, weave.border); this.dot(303, 318, 3, '#fff3d0')
  }
  image(q = .86) { const o = document.createElement('canvas'); o.width = W; o.height = H; const c = o.getContext('2d'); c.imageSmoothingQuality = 'high'; for (let y = 0; y < H; y++) { const t = Math.max(0, (y - 215) / (H - 215)), dx = 15 * Math.sin(t * t * (3 - 2 * t) * 4.6) * Math.min(1, t * 6) + (y < 215 ? 0 : 0)
      c.drawImage(this.out, 0, y * K, W * K, K, dx + 10, y, W, 1) } return o.toDataURL('image/webp', q).split(',')[1] }
}
