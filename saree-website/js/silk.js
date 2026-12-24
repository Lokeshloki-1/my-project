// Silk: one fragment shader that draws woven, folded saree cloth.
// Used live (loom, footer) and by tools/make-pictures.mjs to draw the curtains.
const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uTime,uMode,uWipe,uSeed,uHasText,uFold;
uniform vec3 uPtr;
uniform vec3 uBody[2],uSecond[2],uBorder[2],uZari[2]; uniform vec3 uStyle[2]; // motif,borderW,scale
uniform sampler2D uText;
// whole-number hash: tablets and phones round the usual fract() hash differently on each side of a cell, which shows as thin lines
float perm(float x){return mod((34.*x+1.)*x,289.);}
float hash(vec2 p){p=mod(floor(p+.5),289.);return fract(perm(perm(p.x)+p.y)/41.);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.55+noise(p*2.03+7.1)*.3+noise(p*4.1+3.7)*.15;}
float aa(float d,float w){return smoothstep(w,-w,d);}
// mango (paisley): positive inside
float mango(vec2 q){q.x+=.55*q.y*abs(q.y)-.05;float t=clamp(q.y+.42,0.,1.);
  return .66*sqrt(t)*(1.-t)-abs(q.x)-step(1.,q.y+.42);}
float mangoLine(vec2 q,float e){float o=mango(q),i=mango(q*1.45+vec2(0,.05));
  float dotc=.09-length(q+vec2(0,.12));
  return clamp(smoothstep(-e,e,o)-smoothstep(-e,e,i)+smoothstep(-e,e,dotc)*1.,0.,1.);}
// the other patterns, one for each saree
vec2 drop(vec2 q){q.x+=mod(floor(q.y),2.)*.5;return fract(q)-.5;}
float design(float m,vec2 g,float e){
  float w=e*6.;
  if(m<10.5){
    if(m<7.5){vec2 f=drop(g*3.8);float r=length(f),a=atan(f.y,f.x);return max(aa(abs(r-.23-.11*abs(cos(a*4.)))-.028,w),aa(r-.09,w));} // lotus
    if(m<8.5){vec2 f=drop(g*3.8);vec2 h=f-vec2(0,.07);float o=length(h*vec2(1.45,1.))-.33;
      return max(max(aa(abs(o)-.028,w),aa(length(h*vec2(1.3,1.))-.13,w)),aa(abs(f.x)-.022,w)*step(f.y,-.26));} // peacock eye
    if(m<9.5){vec2 f=drop(g*4.6);float r=length(f),a=atan(f.y,f.x);return aa(r-.1-.26*pow(abs(cos(a*4.)),5.),w);} // star
    float y=g.y*8.+abs(fract(g.x*4.)-.5)*2.2;return max(aa(abs(fract(y)-.5)-.09,w*1.6),aa(abs(fract(y+.5)-.5)-.025,w*1.6)*.8);} // zigzag
  if(m<14.5){
    if(m<11.5){vec2 q=g*vec2(3.6,7.2);q.x+=mod(floor(q.y),2.)*.5;vec2 f=vec2(fract(q.x)-.5,fract(q.y)*.5);float r=length(f);
      return aa(abs(fract(r*7.)-.5)-.17,w*5.)*step(r,.56);} // waves
    if(m<12.5){vec2 f=drop(g*3.6);float d=abs(floor(f.x*13.+.5))/13.+abs(floor(f.y*13.+.5))/13.;return max(step(.27,d)*step(d,.4),step(d,.1));} // ikat diamond
    if(m<13.5){vec2 q=g*3.4;float x=q.x+.17*sin(q.y*6.283);float z=aa(abs(fract(x)-.5)-.028,w);
      vec2 f=vec2(fract(x)-.5,fract(q.y*2.)-.5);f.x+=mod(floor(q.y*2.),2.)<1.?.23:-.23;return max(z,aa(length(f*vec2(1.,1.9))-.2,w*1.5));} // creeper
    vec2 f=drop(g*3.4);float r=length(f),a=atan(f.y,f.x);
    return max(max(aa(abs(r-.34)-.035,w),aa(r-.08,w)),aa(abs(sin(a*4.))*r-.022,w)*step(r,.34));} // chakra
  if(m<18.5){
    if(m<15.5){vec2 f=drop(g*4.);float r=length(f),a=atan(f.y,f.x),s=mod(a,.785398)-.3927;
      return max(aa(length(vec2(cos(s),sin(s))*r-vec2(.3,0))-.065,w),aa(r-.12,w));} // dotted ring
    if(m<16.5){vec2 q=g*3.4;vec2 f=fract(q)-.5;vec2 k=abs(f);float p=min(length(k-vec2(.17,0))-.13,length(k-vec2(0,.17))-.13);
      vec2 c=fract(q+.5)-.5;return max(max(aa(p,w),aa(abs(c.x)+abs(c.y)-.09,w)),0.);} // jasmine cross
    if(m<17.5){vec2 f=drop(g*3.8);float t=(f.y+.3)/.62;float x=floor(t*4.)/4.;
      return max(aa(abs(f.x)-.36*(1.-x),w)*step(0.,t)*step(t,1.),aa(length(f-vec2(0,.4))-.05,w));} // temple tower
    vec2 q=g*vec2(3.4,3.9);vec2 f=abs(drop(q));float h=max(f.x*.866+f.y*.5,f.y);return max(aa(abs(h-.4)-.025,w),aa(h-.1,w));} // honeycomb
  if(m<21.5){
    if(m<19.5){vec2 f=drop(g*3.2);vec2 q=vec2(abs(f.x)-.2,f.y);q.x=-q.x;return mangoLine(q*2.1,w*1.6);} // paired mangoes
    if(m<20.5){vec2 f=drop(g*3.8);float o=length(f)-.34,i=length(f-vec2(0,.13))-.28;
      return max(aa(max(o,-i),w),aa(length(f-vec2(0,.12))-.085,w));} // crescent
    vec2 f=abs(drop(g*5.5));return max(aa(f.x-.045,w)*step(f.y,.24),aa(f.y-.045,w)*step(f.x,.24));} // cross stitch
  if(m<22.5){vec2 f=abs(drop(g*3.2));float d=max(f.x,f.y);return max(max(aa(abs(d-.37)-.028,w),aa(abs(d-.22)-.025,w)),aa(d-.07,w));} // nested squares
  if(m<23.5){float d=(g.x+g.y)*5.;float z=aa(abs(fract(d)-.5)-.05,w*3.);vec2 k=vec2(fract((g.x-g.y)*7.)-.5,fract(d+.5)-.5);
    return max(z,aa(length(k)-.14,w*4.));} // diagonal
  vec2 f=drop(g*3.6);float c=min(min(length(f-vec2(0,.17))-.12,length(f-vec2(-.16,-.1))-.12),length(f-vec2(.16,-.1))-.12);
  return max(aa(c,w),0.);} // three petals
// body colour + zari mask. p.x runs along the saree, p.y up from the border edge.
vec4 weave(vec2 p,vec3 body,vec3 second,vec3 border,vec3 zari,vec3 st,float e){
  float m=st.x,bw=st.y; vec3 c=body; float z=0.;
  vec2 g=p*st.z*(m>3.5&&m<4.5?1.6:2.2);
  if(m>.5&&m<1.5){vec2 q=g*5.;float r=floor(q.y);q.x+=mod(r,2.)*.5;vec2 f=fract(q)-.5;f.x*=mod(floor(q.x)+r,2.)<1.?1.:-1.;z=mangoLine(f*1.75,e*9.);}
  else if(m>1.5&&m<2.5){vec2 f=abs(fract(g*4.5)-.5);z=max(aa(f.x-.018,e*4.),aa(f.y-.018,e*4.));vec2 k=fract(g*4.5+.5)-.5;z=max(z,aa(length(k)-.07,e*4.));z*=.95;}
  else if(m>2.5&&m<3.5){float f=abs(fract(g.x*9.)-.5);z=aa(f-.05,e*9.)*.8;c=mix(c,second,aa(f-.2,e*9.));}
  else if(m>3.5&&m<4.5){vec2 f=fract(g*2.6);float a=step(.5,f.x),b=step(.5,f.y);c=mix(body,second,(a+b)*.5);
    vec2 l=abs(fract(g*2.6+.25)-.5);float ln=max(aa(l.x-.022,e*3.),aa(l.y-.022,e*3.));c=mix(c,zari*1.05,ln*.85);}
  else if(m>4.5&&m<5.5){vec2 q=g*5.5;q.x+=mod(floor(q.y),2.)*.5;vec2 f=fract(q)-.5;float r=length(f);z=aa(abs(r-.17)-.025,e*6.)+aa(r-.085,e*6.);}
  else if(m>6.5){z=design(m,g,e);}
  else if(m>5.5){vec2 q=g*3.6;vec2 d=vec2(q.x+q.y,q.x-q.y);vec2 f=abs(fract(d)-.5);z=aa(.5-max(f.x,f.y)-.035,e*5.);
    vec2 k=fract(d)-.5;k=vec2(k.x+k.y,k.x-k.y)*.7;float fl=length(k)-.16-.06*cos(atan(k.y,k.x)*8.);z=max(z,aa(abs(fl)-.022,e*4.));z=max(z,aa(length(k)-.07,e*4.));}
  c=mix(c,second,.18*fbm(p*vec2(3.,60.))); // slubs in the yarn
  // border
  float y=p.y, tip=bw*.42;
  float tri=abs(fract(p.x*(6.5-bw*10.))-.5)*2.;              // temple points
  float edge=bw+tip*(1.-tri);
  float inB=aa(y-edge,e*1.5);
  if(inB>0.){float bz=0.;
    bz=max(bz,aa(abs(y-edge+.004)-.004,e));
    float ti=bw+tip*(1.-tri)*.5;bz=max(bz,aa(y-ti,e)*aa(bw-y,e));               // small gold point inside the big one
    bz=max(bz,aa(abs(y-bw*.95)-bw*.022,e));
    float zg=abs(fract(p.x/(bw*.22))-.5)*2.;bz=max(bz,aa(abs(y-bw*(.86+.045*(zg-.5)))-bw*.012,e));
    // broad gold band with mangoes left in the ground colour
    float band=aa(abs(y-bw*.55)-bw*.245,e);
    float s=bw*.33;vec2 q=vec2(p.x/s,(y-bw*.55)/s);float id=floor(q.x);vec2 f=vec2(fract(q.x)-.5,q.y);f.x*=mod(id,2.)<1.?1.:-1.;
    float cut=mangoLine(f*1.02,e/s*1.2);
    float kind=mod(m,3.); // each pattern also gets one of three borders
    if(kind<.5){float a=atan(f.y,f.x),r=length(f);cut=max(aa(abs(r-.27-.06*cos(a*6.))-.035,e/s),aa(r-.09,e/s));}
    else if(kind>1.5){float d=abs(f.x)+abs(f.y)*.85;cut=max(aa(abs(d-.33)-.04,e/s),aa(d-.13,e/s));}
    vec2 k=vec2(fract(q.x+.5)-.5,abs(q.y)-.5);cut=max(cut,aa(abs(k.x)+abs(k.y)-.1,e/s));
    cut=max(cut,aa(abs(abs(q.y)-.67)-.022,e/s));
    bz=max(bz,band*(1.-cut));
    float zb=abs(fract(p.x/(bw*.16))-.5)*2.;bz=max(bz,aa(abs(y-bw*.225)-bw*.05*zb,e));
    bz=max(bz,aa(abs(y-bw*.14)-bw*.018,e));
    bz=max(bz,aa(y-bw*.085,e)*aa(abs(fract(y/(bw*.03))-.5)-.36,.12));
    c=mix(c,border,inB);z=mix(z,bz,inB);}
  return vec4(c,clamp(z,0.,1.));}
vec4 pick(vec2 p,float k,float e){
  vec4 a=weave(p,uBody[0],uSecond[0],uBorder[0],uZari[0],uStyle[0],e);a.a+=0.;
  if(k<=0.)return a;
  vec4 b=weave(p,uBody[1],uSecond[1],uBorder[1],uZari[1],uStyle[1],e);
  return mix(a,b,k);}
float H(vec2 p){float t=uTime,s=uSeed*17.3;
  if(uMode<.5){ // curtain
    float w=fbm(vec2(p.x*1.1+s+t*.03,p.y*.55-t*.05));
    float a=p.x*uFold+w*5.+sin(p.y*2.+t*.4+p.x*2.)*.22;
    float h=.5*sin(a)+.24*sin(a*1.9+1.3+w*3.)+.09*sin(a*4.1+w*6.);
    float d=length(p-uPtr.xy);h+=uPtr.z*.55*exp(-d*d*14.)*cos(d*16.-t*4.);
    return h*(.75+.25*smoothstep(1.,0.,p.y));}
  if(uMode<1.5){ // on the hanger
    float a=p.x*uFold+fbm(vec2(p.x*1.5+s,p.y*.7))*2.2;return (.46*sin(a+.6)+.2*sin(a*2.2+s))*(.5+.5*smoothstep(1.4,.3,p.y));}
  if(uMode<2.5){return .16*sin(p.y*9.+p.x*3.+fbm(p*2.)*2.)+.1*sin(p.x*7.+t*.3);} // on the loom
  // draped close-up
  vec2 q=p;float an=.62+uSeed*.09;q=mat2(cos(an),-sin(an),sin(an),cos(an))*q;
  float w=fbm(q*vec2(1.3,.6)+s);float a=q.x*uFold+w*5.+q.y*1.2;
  return .5*sin(a)+.26*sin(a*1.7+w*5.+1.)+.1*sin(a*3.9+w*9.);}
void main(){
  vec2 uv=gl_FragCoord.xy/uRes;float asp=uRes.x/uRes.y;vec2 p=vec2(uv.x*asp,uv.y);
  float e=1.4/uRes.y,alpha=1.;
  float E=.004;float h=H(p);vec2 g=vec2(H(p+vec2(E,0))-h,H(p+vec2(0,E))-h)/E;
  vec4 c;float k=0.,wedge=0.,txt=0.;vec3 zari=uZari[0];float shadeK=1.;
  if(uMode<.5){
    float ln=uWipe*(asp+.5)-.25;float ed=p.x-ln+.07*sin(p.y*5.+uTime*.8)+.03*sin(p.y*13.-uTime);
    k=smoothstep(.004,-.004,ed)*step(.0001,uWipe);
    vec2 q=vec2(p.x+g.x*.0022,p.y-.015+h*.01);
    c=pick(q,k,e*1.3);
    wedge=(exp(-abs(ed)*26.))*step(.0001,uWipe)*step(uWipe,.9999);
    if(uHasText>.5){vec2 tq=vec2((p.x+g.x*.0035)/asp,p.y+h*.012);txt=texture2D(uText,tq).a;}
  }else if(uMode<1.5){
    // folded length over a hanger bar: border down one side, pallu at the foot
    float cx=asp*.5,half_=asp*mix(.455,.36,smoothstep(0.,1.,uv.y));
    float sx=(p.x-cx)/half_;                       // -1..1
    float hem=.035+.018*sin(sx*5.+uSeed*9.)+.012*h;
    float rag=.012*h;
    alpha=smoothstep(1.,1.-.012,abs(sx)+rag)*smoothstep(hem-.003,hem+.003,uv.y);
    float W=(sx*.5+.5)*.72;                        // across the cloth
    vec2 body=vec2(p.y+g.y*.002,W+g.x*.0011);
    vec2 foot=vec2(W*1.15+g.x*.0012,(p.y-hem)*.9);
    float cut=uStyle[0].y*1.42;
    c=foot.y<cut?pick(foot,0.,e):pick(body,0.,e);
    shadeK=mix(.62,1.,smoothstep(1.,.72,abs(sx)));
  }else if(uMode<2.5){
    float x=uv.x;float side=min(x,1.-x)*asp;
    vec2 q=vec2(p.y+uTime*0.,side*.9+h*.002);
    float ln=uWipe*1.3-.1;float ed=(1.-uv.y)-ln+.02*sin(uv.x*14.);k=smoothstep(.003,-.003,ed)*step(.0001,uWipe);
    vec2 pal=vec2(p.x*.9,(p.y-.02));float cut=mix(uStyle[0].y,uStyle[1].y,k)*1.42;
    c=pal.y<cut&&side*.9>.1?pick(pal,k,e):pick(q,k,e);
    wedge=exp(-abs(ed)*40.)*step(.0001,uWipe)*step(uWipe,.9999);
  }else{
    float an=-.35+.5*fract(uSeed*3.7);vec2 q=mat2(cos(an),-sin(an),sin(an),cos(an))*(p-vec2(asp*.5,.5));
    q+=vec2(g.x,g.y)*.0016+.009*vec2(h,-h);q.y+=.42;
    c=q.y<0.?pick(vec2(q.x*1.3+3.,-q.y*.8+.35),0.,e*1.3):pick(q+3.*vec2(1,0),0.,e*1.3);
    if(q.y<0.)shadeK=mix(.45,1.,smoothstep(0.,.1,-q.y));
  }
  zari=mix(uZari[0],uZari[1],k);
  float yarn=.5+.5*sin((gl_FragCoord.x*.5+gl_FragCoord.y)*1.3);
  vec3 metal=zari*(.74+.3*noise(gl_FragCoord.xy*.45)+.16*yarn);
  c.rgb=mix(c.rgb,c.rgb*.05+metal*.93,c.a*.94);
  if(txt>0.){c.rgb=mix(c.rgb,vec3(.93,.72,.34),txt);c.a=mix(c.a,1.,txt);}
  float bump=uMode<.5?.075:uMode<1.5?.06:uMode<2.5?.07:.085;
  vec3 n=normalize(vec3(-g*bump,1.));
  vec3 L=normalize(vec3(-.55,.5,.75)),V=vec3(0,0,1),Hv=normalize(L+V);
  float df=max(dot(n,L),0.);
  float sp=pow(max(dot(n,Hv),0.),uMode>1.5&&uMode<2.5?40.:26.);
  float sheen=pow(1.-abs(n.z),2.);
  float occ=mix(.42,1.08,smoothstep(-.75,.5,h));
  float th=noise(gl_FragCoord.xy*vec2(.9,.35))*.5+noise(gl_FragCoord.xy*vec2(.3,1.1))*.5;
  vec3 col=c.rgb*(.2+1.12*df)*occ*(.93+.14*th);
  col+=mix(c.rgb*1.1+.06,zari*1.3+.12,c.a)*sp*mix(.34,.75,c.a)*occ;
  col+=c.rgb*sheen*.35;
  col+=vec3(1.,.82,.5)*wedge*.35;
  col*=shadeK;
  if(uMode<.5)col*=.8+.2*smoothstep(1.15,.2,uv.y);
  gl_FragColor=vec4(clamp(col,0.,1.)*alpha,alpha);}
`
// the weaving part alone
export const WEAVE = FRAG.slice(0, FRAG.indexOf('vec4 pick('))
export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)

export class Silk {
  constructor(canvas, { mode = 0, fold = 13, seed = 0, maxWidth = 1100, keep = false } = {}) {
    this.canvas = canvas; this.time = 0; this.wipe = 0; this.ptr = [0, 0, 0]
    Object.assign(this, { mode, fold, seed, maxWidth })
    const gl = this.gl = canvas.getContext('webgl', { alpha: true, antialias: false, preserveDrawingBuffer: keep, powerPreference: 'high-performance' })
    if (!gl) return
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o }
    const pr = this.pr = gl.createProgram()
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'))
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'a'), 2, gl.FLOAT, false, 0, 0)
    this.u = n => (this.loc ??= {})[n] ??= gl.getUniformLocation(pr, n)
  }
  set(a, b = a) {
    const { gl, u } = this; this.a = a; this.b = b; if (!gl) { this.canvas.style.background = b.body; return }
    for (const [n, k] of [['uBody', 'body'], ['uSecond', 'second'], ['uBorder', 'border'], ['uZari', 'zari']])
      gl.uniform3fv(u(n), [...rgb(a[k]), ...rgb(b[k])])
    gl.uniform3fv(u('uStyle'), [a.motif, a.borderW, a.scale, b.motif, b.borderW, b.scale])
  }
  // Weave words into the cloth. draw(ctx, w, h) paints them.
  text(draw) {
    const { gl } = this; if (!gl) return
    const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height
    draw(c.getContext('2d'), c.width, c.height)
    this.tex ??= gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    this.hasText = 1
  }
  size(w, h) {
    const s = Math.min(this.maxWidth / w, Math.min(devicePixelRatio, 1.5), 1100 / h)
    const W = Math.round(w * s), H = Math.round(h * s)
    if (this.canvas.width === W && this.canvas.height === H) return false
    this.canvas.width = W; this.canvas.height = H; return true
  }
  draw() {
    const { gl, u, canvas: c } = this; if (!gl || !this.a) return
    gl.viewport(0, 0, c.width, c.height)
    gl.uniform2f(u('uRes'), c.width, c.height)
    gl.uniform1f(u('uTime'), this.time); gl.uniform1f(u('uMode'), this.mode); gl.uniform1f(u('uWipe'), this.wipe)
    gl.uniform1f(u('uSeed'), this.seed); gl.uniform1f(u('uFold'), this.fold); gl.uniform1f(u('uHasText'), this.hasText || 0)
    gl.uniform3fv(u('uPtr'), this.ptr)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
