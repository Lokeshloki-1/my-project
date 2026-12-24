// The endless saree as a real 3D strip of cloth: gathered on the left, arched in the middle, looped back on the right.
// Each photograph is one length of it with its own texture, so there is no size limit.
const VS = `
attribute vec2 a; uniform float uQ,uW,uH,uAsp,uPhase; uniform mediump float uGhost;
varying vec2 vUv; varying float vShade,vSpec,vFade;
vec3 pos(float s,float v){
  float k=uH/.6,S=s/k,A=uAsp/k;
  float x=S, y=-.04+.15*S-.075*S*S+.022*sin(S*4.+uPhase), z=-.17*S*S, tw=.06*sin(S*3.+uPhase*.7);
  float L=smoothstep(0.,.5,-S-A*.25);
  z+=L*.12*sin(S*30.+uPhase*3.); x+=L*.025*cos(S*30.+uPhase*3.); y+=-L*L*.2+L*.02*sin(S*30.+uPhase*3.); tw+=L*.8;
  float base=A*.27;
  if(S>base){ float g=(S-base)*6.2; x=base+sin(g)*.17; y+=(1.-cos(g))*.13; z-=(S-base)*.45; tw-=min(g*.6,2.5); }
  float hh=.6*(1.-.1*L);
  y+=v*hh*cos(tw)+.013*sin(S*7.+v*4.+uPhase*2.); z+=v*hh*sin(tw)+.018*sin(S*11.+uPhase*2.)*v;
  return vec3(x,y,z)*k;
}
void main(){
  float k=uH/.6,A=uAsp/k;
  float s=clamp(uQ+a.x*uW,-(A*.25+1.05)*k,(A*.29+.86)*k);
  float u=(s-uQ)/uW;
  vec3 p=pos(s,a.y);
  vec3 n=normalize(cross(pos(s+.012,a.y)-p,pos(s,a.y+.02)-p));
  vec3 Ld=normalize(vec3(-.35,.45,.82));
  float d=dot(n,Ld);
  vShade=n.z>0.?.42+.68*max(d,0.):.3+.25*abs(d);
  vSpec=n.z>0.?pow(max(dot(n,normalize(Ld+vec3(0,0,1))),0.),22.):0.;
  vFade=1.-.45*smoothstep(0.,.6,-s/k-A*.25)-.35*smoothstep(0.,.7,s/k-A*.29);
  vUv=vec2(u,.5-a.y);
  if(uGhost>.5){ p=p*vec3(-.85,.55,.6)+vec3(.15,.3,-.35); }
  float D=2.4,w=D-p.z;
  gl_Position=vec4(p.x*D*2./uAsp,p.y*D*2.,-p.z,w);
}`
const FS = `
precision mediump float; uniform sampler2D uTex; uniform mediump float uGhost;
varying vec2 vUv; varying float vShade,vSpec,vFade;
void main(){
  vec3 c=texture2D(uTex,vUv).rgb*vShade*vFade+vec3(1.,.8,.45)*vSpec*.22;
  float al=uGhost>.5?.09*(1.-smoothstep(.25,.6,abs(vUv.y-.5))):1.;
  gl_FragColor=vec4(c*al,al);
}`

export function makeRibbon(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true })
  if (!gl) return null
  const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o }
  const pr = gl.createProgram()
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS))
  gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr)
  const NU = 26, NV = 8, verts = []
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
    const u0 = i / NU, u1 = (i + 1) / NU, v0 = j / NV - .5, v1 = (j + 1) / NV - .5
    verts.push(u0, v0, u1, v0, u0, v1, u0, v1, u1, v0, u1, v1)
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const U = Object.fromEntries(['uQ', 'uW', 'uH', 'uAsp', 'uPhase', 'uGhost'].map(n => [n, gl.getUniformLocation(pr, n)]))
  const tex = []
  return {
    set(i, source) {
      tex[i] ??= gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex[i])
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    },
    // at: how many lengths have been pulled past the middle of the screen
    draw(at, ratio) {
      const n = tex.length, W = canvas.width, H = canvas.height, asp = W / H
      const h = Math.min(.56, asp * .98), w = h * ratio, k = h / .6, A = asp / k
      const min = -(A * .25 + 1.05) * k, max = (A * .29 + .86) * k
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.uniform1f(U.uW, w); gl.uniform1f(U.uH, h); gl.uniform1f(U.uAsp, asp); gl.uniform1f(U.uPhase, at * 1.3)
      for (const ghost of [1, 0]) {
        ghost ? gl.disable(gl.DEPTH_TEST) : gl.enable(gl.DEPTH_TEST)
        gl.uniform1f(U.uGhost, ghost)
        for (let i = Math.floor(at + min / w) - 1; i <= Math.ceil(at + max / w) + 1; i++) {
          const q = (i - at - .61) * w // the photograph on length i sits in the middle when at === i
          if (q + w < min || q > max) continue
          gl.bindTexture(gl.TEXTURE_2D, tex[((i % n) + n) % n]); gl.uniform1f(U.uQ, q)
          gl.drawArrays(gl.TRIANGLES, 0, verts.length / 2)
        }
      }
    },
  }
}
