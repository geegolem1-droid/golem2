// Draws a figure: light, shadow and bones, with the graphics chip of this device and nothing else. No service and no library.
// A model file is one line of words about its parts, then its numbers, packed. tools/figure makes it.
export const V = (x = 0, y = 0, z = 0) => [x, y, z], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]), unit = a => mul(a, 1 / (len(a) || 1)), mix = (a, b, t) => a + (b - a) * t, mixV = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
// Turns are quaternions [x, y, z, w].
export const Q = { one: [0, 0, 0, 1],
  axis: (a, r) => { const s = Math.sin(r / 2), u = unit(a); return [u[0] * s, u[1] * s, u[2] * s, Math.cos(r / 2)]; },
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  back: q => [-q[0], -q[1], -q[2], q[3]],
  turn: (q, v) => { const u = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, mul(t, q[3])), cross(u, t)); },
  // In degrees: nod forward, turn to his left, lean to his right shoulder.
  deg: (x = 0, y = 0, z = 0) => { const r = Math.PI / 180; return Q.mul(Q.axis([0, 1, 0], y * r), Q.mul(Q.axis([1, 0, 0], x * r), Q.axis([0, 0, 1], z * r))); },
  slerp: (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } let p = 1 - t, q = t * s; if (d < 0.9995) { const o = Math.acos(d), i = 1 / Math.sin(o); p = Math.sin((1 - t) * o) * i; q = Math.sin(t * o) * i * s; } const r = [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q, a[3] * p + b[3] * q], l = Math.hypot(...r) || 1; return r.map(x => x / l); },
  // The turn that makes the x of something point along x, and its y as close to y as it goes.
  look: (x, y) => { const a = unit(x), c = unit(cross(a, y)), b = cross(c, a), m = [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]], t = m[0] + m[4] + m[8]; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4]; } else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]; } else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s]; } else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s]; } return q; } };

// ---- the model file ----
export async function unpack(text) {
  const nl = text.indexOf('\n'), head = JSON.parse(text.slice(0, nl)), bin = atob(text.slice(nl + 1).trim()), z = new Uint8Array(bin.length); for (let i = 0; i < z.length; i++) z[i] = bin.charCodeAt(i);
  const raw = new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), n = head.points; let at = 0; const take = k => raw.subarray(at, at += k), lo = take(n * 3), hi = take(n * 3), nor = take(n * 2), col = take(n * 4), bon = take(n * 8), il = take(head.corners), ih = take(head.corners);
  // Both arms are the same: the left one is made here, as the mirror of the right one.
  const names = Object.keys(head.bones), twin = names.map(b => { const o = b.endsWith('R') ? b.slice(0, -1) + 'L' : b; return names.indexOf(o) < 0 ? names.indexOf(b) : names.indexOf(o); }), extra = head.parts.filter(p => p[3]).reduce((s, p) => s + p[1], 0), more = head.parts.filter(p => p[3]).reduce((s, p) => s + p[2], 0), N = n + extra, STEP = 28, buf = new ArrayBuffer(N * STEP), f = new Float32Array(buf), u = new Uint8Array(buf), s8 = new Int8Array(buf), idx = new Uint16Array(head.corners + more), size = [0, 1, 2].map(i => (head.hi[i] - head.lo[i]) / 65535), wide = N > 65535; if (wide) throw new Error('Too many points');
  let p0 = 0, i0 = 0, out = n, oi = head.corners; const acc = [0, 0, 0], P = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { acc[k] = (acc[k] + lo[i + k * n] + hi[i + k * n] * 256) & 0xffff; P[i * 3 + k] = head.lo[k] + acc[k] * size[k]; }
  const put = (j, i, m) => { const b = j * STEP, q = j * 7; f[q] = m ? -P[i * 3] : P[i * 3]; f[q + 1] = P[i * 3 + 1]; f[q + 2] = P[i * 3 + 2]; const sx = nor[i] << 24 >> 24, sy = nor[i + n] << 24 >> 24; s8[b + 12] = sx; s8[b + 13] = sy; u[b + 14] = m ? 1 : 0; for (let k = 0; k < 4; k++) u[b + 16 + k] = col[i + k * n]; for (let k = 0; k < 8; k++) u[b + 20 + k] = m && k < 3 ? twin[bon[i + k * n]] : bon[i + k * n]; };
  for (const [, np, nc, both] of head.parts) { let last = 0; for (let i = 0; i < np; i++) { put(p0 + i, p0 + i, false); if (both) put(out + i, p0 + i, true); } for (let i = 0; i < nc; i++) { last = (last + il[i0 + i] + ih[i0 + i] * 256) & 0xffff; idx[i0 + i] = p0 + last; } if (both) { for (let i = 0; i < nc; i += 3) { idx[oi] = idx[i0 + i] - p0 + out; idx[oi + 1] = idx[i0 + i + 2] - p0 + out; idx[oi + 2] = idx[i0 + i + 1] - p0 + out; oi += 3; } out += np; } p0 += np; i0 += nc; }
  return { buf, idx, STEP, names, bones: names.map(k => ({ name: k, up: head.bones[k][0] === null ? -1 : names.indexOf(head.bones[k][0]), at: head.bones[k].slice(1) })) };
}

// ---- the pictures ----
const MOST = 72, HEAD = `#version 300 es
precision highp float;precision highp int;
uniform vec4 B[${MOST * 3}];uniform mat4 view,sun;`;
const POINTS = HEAD + `
layout(location=0) in vec3 at;layout(location=1) in vec3 no;layout(location=2) in vec4 col;layout(location=3) in uvec4 who;layout(location=4) in vec4 how;
out vec3 P,N,C,L;out float ao;flat out int stuff;out vec4 S;
void main(){vec2 o=no.xy;vec3 n=vec3(o,1.-abs(o.x)-abs(o.y));if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.);if(no.z>0.)n.x=-n.x;
vec4 a=vec4(0),b=vec4(0),c=vec4(0);for(int i=0;i<3;i++){int k=int(who[i])*3;a+=B[k]*how[i];b+=B[k+1]*how[i];c+=B[k+2]*how[i];}
vec4 p=vec4(at,1);P=vec3(dot(a,p),dot(b,p),dot(c,p));N=vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n));C=col.rgb;ao=col.a;L=at;stuff=int(who.w);S=sun*vec4(P,1);gl_Position=view*vec4(P,1);}`;
const FACES = `#version 300 es
precision highp float;precision highp int;precision highp sampler2DShadow;
in vec3 P,N,C,L;in float ao;flat in int stuff;in vec4 S;uniform vec3 eye,keyDir,keyCol,rimCol,skyCol,floorCol;uniform sampler2DShadow dark;uniform sampler2D glow;uniform float lamp;uniform vec3 lips;uniform vec4 look[24];out vec4 o;
float D(float nh,float r){float a=r*r;a*=a;float d=nh*nh*(a-1.)+1.;return a/(3.1416*d*d);}
float shade(vec3 n){vec3 s=S.xyz/S.w*.5+.5;float b=.0016+.004*(1.-max(dot(n,keyDir),0.));s.z-=b;float t=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)t+=texture(dark,vec3(s.xy+vec2(i,j)*(1.35/1024.),s.z));return t/9.;}
float h1(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){vec3 n=normalize(N),v=normalize(eye-P);float px=length(fwidth(L));vec4 m=look[stuff];float rough=m.x,metal=m.y,sheen=m.z,soft=m.w;vec3 c=pow(C,vec3(2.2));
if(stuff==2&&px<.9){float s=1.-smoothstep(.25,.9,px);vec3 q=L*3.1;float a0=ns(q),k=.9*s;vec3 g=vec3(ns(q+vec3(.35,0,0))-a0,ns(q+vec3(0,.35,0))-a0,ns(q+vec3(0,0,.35))-a0);n=normalize(n-g*k*1.7);c*=mix(1.,.5+1.0*a0,s);}
else if(stuff==4||stuff==5||stuff==20){float s=1.-smoothstep(.12,.5,px);if(s>0.)c*=1.+.22*s*(ns(L*7.)-.5);float st=stuff==4?abs(fract(L.x*.42)-.5):stuff==20?abs(fract((L.y>34.5?1.:-1.)*L.z*.42+.2)-.5):1.;c+=vec3(.026,.021,.016)*(1.-smoothstep(0.,.03+px*.25,st))*smoothstep(1.4,.3,px);}
else if(stuff==3&&px<.6)c*=1.+.16*(ns(L*2.2)-.5);
else if(stuff==0){if(px<.25)rough+=.10*(ns(L*5.)-.5);float d=abs(L.y-lips.y),w=1.-smoothstep(lips.x*.86,lips.x,abs(L.x)),e=max(px,.03);float in_=w*max((1.-smoothstep(-e,e,d-(L.y<lips.y?.30:.16)))*(1.-smoothstep(lips.z+.1,lips.z+.5,L.z)),(1.-smoothstep(1.4,1.6,d))*(1.-smoothstep(lips.z-.75,lips.z-.45,L.z)));c=mix(c,vec3(.012,.004,.003),in_);rough=mix(rough,.8,in_);soft*=1.-in_;}
else if(stuff==12){float g=sin(L.z*1.5+L.y*1.5+2.4*ns(vec3(L.x*.055,L.y*.2,L.z*.35))+5.*ns(vec3(L.x*.02,0,L.z*.12)));c*=.86+.22*g*(1.-smoothstep(.4,1.6,px))+.22*(ns(vec3(L.x*.35,L.y*3.,L.z*4.))-.5);}
else if(stuff==16&&px<.4)c*=.9+.25*(ns(L*3.)-.5);
else if(stuff==19){vec2 q=vec2(L.x/27.8+.5,1.-(L.y-1.55)/4.4);if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&N.z>.5){float k=texture(glow,q).r;c=mix(c,vec3(.012,.008,.006),k);metal*=1.-k;rough=mix(rough,.5,k);}}float a=ao*ao*(3.-2.*ao)*.35+ao*.65;
if(stuff==17){o=vec4(pow(c*1.6,vec3(1./2.2)),1);return;}
float nl=dot(n,keyDir),sh=stuff==0||stuff==9?mix(.38,1.,shade(n)):stuff==10?mix(.4,1.,shade(n))*.6:stuff==6||stuff==7?mix(.34,1.,shade(n)):shade(n),k=max(nl,0.)*sh;vec3 h=normalize(keyDir+v),f0=mix(vec3(.04),c,metal);float nh=max(dot(n,h),0.),vh=max(dot(v,h),0.),nv=max(dot(n,v),0.001);
vec3 F=f0+(1.-f0)*pow(1.-vh,5.);float spec=D(nh,rough)/(4.*mix(max(nl,0.),1.,.5)*mix(nv,1.,.5)+.05);
vec3 warm=soft*vec3(.34,.10,.05)*smoothstep(-.35,.25,nl)*(1.-smoothstep(.1,.75,nl))*mix(.25,1.,sh);
vec3 light=keyCol*k,amb=mix(floorCol,skyCol,n.y*.5+.5)*a;vec3 r=c*(1.-metal)*(light+amb+warm*keyCol*.55);r+=spec*F*light*min(1.,ao*1.4);
vec3 e=reflect(-v,n);float up=smoothstep(-.2,.9,e.y),strip=smoothstep(.55,.95,dot(e,normalize(vec3(-.75,.35,.55))))+.6*smoothstep(.7,.97,dot(e,normalize(vec3(.9,.25,.1))));vec3 env=mix(floorCol*.6,skyCol*1.5,up)+keyCol*.34*strip*(1.-rough);r+=env*(f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.))*a*(1.-rough*.6);
float fr=pow(1.-nv,2.6);r+=sheen*fr*c*(skyCol*2.6+light*.9)*a;
if(stuff==9){float g=max(dot(n,normalize(normalize(vec3(-.35,.55,1.))+v)),0.);r+=vec3(.9,.8,.68)*smoothstep(.985,.993,g)+c*.03;}
if(stuff==2){n=normalize(N);nv=max(dot(n,v),.001);}
float rim=pow(1.-nv,3.)*smoothstep(-.1,.6,dot(n,normalize(vec3(.75,.35,-.75))));r+=rimCol*rim*(.25+c*2.2)*ao;float rim2=pow(1.-nv,3.)*smoothstep(0.,.7,dot(n,normalize(vec3(-.8,.45,-.6))));r+=rimCol*vec3(.45,.5,.65)*rim2*(.12+c)*ao;
vec3 lp=vec3(38.,20.,6.)-P;float ld=dot(lp,lp);r+=c*vec3(1.,.62,.28)*lamp*max(dot(n,normalize(lp)),0.)*420./(ld+260.)*a;
r=r*(2.51*r+.03)/(r*(2.43*r+.59)+.14);o=vec4(pow(clamp(r,0.,1.),vec3(1./2.2)),1);}`;
const FAR = `#version 300 es
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,.9999,1);}`;
// The room behind him: dark, brown and painted, with the evening in an office window.
const ROOM = `#version 300 es
precision highp float;uniform vec2 size;uniform vec3 back0,back1;uniform float pan;out vec4 o;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float w(vec2 p){return n(p)*.55+n(p*2.3+7.)*.3+n(p*5.1+3.)*.15;}
void main(){vec2 u=gl_FragCoord.xy/size;float as=size.x/size.y;vec2 p=vec2((u.x-.5)*as+pan,u.y);float d=length((p-vec2(.06,.60))*vec2(.95,1.05));vec3 c=mix(back1,back0,smoothstep(.05,.95,d));float t=w(p*vec2(5.,7.)+w(p*3.)*1.5);c*=.78+.44*t;c+=vec3(.05,.028,.012)*smoothstep(.55,.8,w(p*vec2(9.,3.)+4.))*(1.-smoothstep(.1,.8,d));c*=1.-.45*smoothstep(.45,1.1,length((u-.5)*vec2(1.1,1.2)));o=vec4(pow(c,vec3(1./2.2)),1);}`;
const persp = (fy, as, n, f) => { const t = 1 / Math.tan(fy / 2); return [t / as, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; }, flat = (w, h, n, f) => [1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1];
const times = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }, from = (e, t) => { const z = unit(sub(e, t)), x = unit(cross([0, 1, 0], z)), y = cross(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]; };
// How each stuff takes light: rough, metal, sheen at the edge, light under the skin.
const STUFF = [[.56, 0, .25, .8], [.36, 0, .2, .8], [.8, 0, .7, 0], [.86, 0, .45, 0], [.82, 0, 1.5, 0], [.62, 0, 1.0, 0], [.75, 0, .5, 0], [.5, 0, .9, 0], [.3, .92, 0, 0], [.12, 0, 0, 0], [.25, 0, 0, 0], [.4, 0, 0, .5], [.34, 0, .15, 0], [.34, .85, 0, 0], [.85, 0, .2, 0], [.22, 0, .1, 0], [.5, 0, .3, 0], [.5, 0, 0, 0], [.12, 0, 0, 0], [.32, .85, 0, 0], [.82, 0, 1.5, 0], [.3, 0, 0, 0], [.3, 0, 0, 0], [.3, 0, 0, 0]].flat();
const SHADE = 1024;
export class Stage {
  constructor(canvas, model, plate = '') {
    const g = this.g = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: false }); if (!g) throw new Error('No WebGL 2'); this.canvas = canvas; this.model = model;
    const make = (v, f) => { const p = g.createProgram(); for (const [k, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const x = g.createShader(k); g.shaderSource(x, s); g.compileShader(x); g.attachShader(p, x); g.deleteShader(x); } g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error('The figure cannot be drawn: ' + g.getProgramInfoLog(p) + (g.getAttachedShaders(p) || []).map(s => g.getShaderInfoLog(s)).join(' ')); const at = {}; return Object.assign(p, { at: n => at[n] ??= g.getUniformLocation(p, n) }); };
    this.main = make(POINTS, FACES); this.cast = make(POINTS, '#version 300 es\nprecision mediump float;void main(){}'); this.room = make(FAR, ROOM); this.empty = g.createVertexArray(); this.vao = g.createVertexArray(); g.bindVertexArray(this.vao); const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, model.buf, g.STATIC_DRAW); const s = model.STEP;
    g.vertexAttribPointer(0, 3, g.FLOAT, false, s, 0); g.vertexAttribPointer(1, 3, g.BYTE, true, s, 12); g.vertexAttribPointer(2, 4, g.UNSIGNED_BYTE, true, s, 16); g.vertexAttribIPointer(3, 4, g.UNSIGNED_BYTE, s, 20); g.vertexAttribPointer(4, 4, g.UNSIGNED_BYTE, true, s, 24); for (let i = 0; i < 5; i++) g.enableVertexAttribArray(i); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ELEMENT_ARRAY_BUFFER, model.idx, g.STATIC_DRAW); g.bindVertexArray(null); this.count = model.idx.length;
    this.map = g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.map); g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT24, SHADE, SHADE); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE], [g.TEXTURE_COMPARE_FUNC, g.LEQUAL]]) g.texParameteri(g.TEXTURE_2D, k, v); this.fbo = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, this.fbo); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, this.map, 0); g.drawBuffers([g.NONE]); g.bindFramebuffer(g.FRAMEBUFFER, null);
    // The words on the nameplate.
    const t = document.createElement('canvas'), k = t.getContext('2d'); t.width = 512; t.height = 80; k.fillStyle = '#000'; k.fillRect(0, 0, 512, 80); k.fillStyle = '#fff'; k.font = '600 50px "Source Serif 4", Georgia, "Times New Roman", serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; const w = k.measureText(plate).width, gap = Math.min(9, Math.max(0, (440 - w) / Math.max(1, plate.length))); let x = 256 - (w + gap * (plate.length - 1)) / 2; k.textAlign = 'left'; for (const c of plate) { k.fillText(c, x, 42); x += k.measureText(c).width + gap; } this.words = g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.words); g.texImage2D(g.TEXTURE_2D, 0, g.R8, g.RED, g.UNSIGNED_BYTE, t); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    this.B = new Float32Array(model.bones.length * 12);
  }
  // pose: for each bone [turn, place, size], in the room.
  bones(pose) { const B = this.B; this.model.bones.forEach((b, i) => { const [q, p, k = 1] = pose[i], [x, y, z, w] = q, m = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]; for (let r = 0; r < 3; r++) { const o = i * 12 + r * 4, a = m[r * 3] * k, c = m[r * 3 + 1] * k, d = m[r * 3 + 2] * k; B[o] = a; B[o + 1] = c; B[o + 2] = d; B[o + 3] = p[r] - a * b.at[0] - c * b.at[1] - d * b.at[2]; } }); }
  draw({ eye = [7, 49, 118], at = [1, 33, 0], fov = 32, room = [[.018, .011, .007], [.30, .17, .085]], lamp = 0, lips = [0, -99, 0] } = {}) {
    const g = this.g, c = this.canvas, as = c.width / c.height, key = unit([-0.60, 0.40, 0.88]), sun = times(flat(66, 62, 10, 260), from(add([0, 26, 4], mul(key, 130)), [0, 26, 4])), view = times(persp(fov * Math.PI / 180, as, 10, 400), from(eye, at));
    g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL); g.disable(g.BLEND); g.bindVertexArray(this.vao); g.useProgram(this.cast); g.bindFramebuffer(g.FRAMEBUFFER, this.fbo); g.viewport(0, 0, SHADE, SHADE); g.clear(g.DEPTH_BUFFER_BIT); g.uniform4fv(this.cast.at('B'), this.B); g.uniformMatrix4fv(this.cast.at('view'), false, sun); g.uniformMatrix4fv(this.cast.at('sun'), false, sun); g.enable(g.POLYGON_OFFSET_FILL); g.polygonOffset(1.5, 2); g.drawElements(g.TRIANGLES, this.count, g.UNSIGNED_SHORT, 0); g.disable(g.POLYGON_OFFSET_FILL);
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, c.width, c.height); g.clear(g.DEPTH_BUFFER_BIT); const m = this.main; g.enable(g.CULL_FACE); g.useProgram(m); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, this.map); g.uniform1i(m.at('dark'), 0); g.uniform4fv(m.at('B'), this.B); g.uniformMatrix4fv(m.at('view'), false, view); g.uniformMatrix4fv(m.at('sun'), false, sun); g.uniform3fv(m.at('eye'), eye); g.uniform3fv(m.at('keyDir'), key); g.uniform3f(m.at('keyCol'), 2.75, 2.42, 2.02); g.uniform3f(m.at('rimCol'), 2.3, 1.35, .62); g.uniform3f(m.at('skyCol'), .27, .25, .25); g.uniform3f(m.at('floorCol'), .15, .095, .06); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, this.words); g.uniform1i(m.at('glow'), 1); g.uniform1f(m.at('lamp'), lamp); g.uniform3fv(m.at('lips'), lips); g.uniform4fv(m.at('look'), STUFF); g.drawElements(g.TRIANGLES, this.count, g.UNSIGNED_SHORT, 0);
    g.disable(g.CULL_FACE); g.bindVertexArray(this.empty); g.useProgram(this.room); g.uniform2f(this.room.at('size'), c.width, c.height); g.uniform3fv(this.room.at('back0'), room[0]); g.uniform3fv(this.room.at('back1'), room[1]); g.uniform1f(this.room.at('pan'), 0); g.drawArrays(g.TRIANGLES, 0, 3); g.bindVertexArray(null);
  }
  end() { this.g.getExtension('WEBGL_lose_context')?.loseContext(); }
}
