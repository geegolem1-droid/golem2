// Clear silver liquid glass. It bends the part of the screen that is behind it, the way a drop of water or thick glass does.
// The picture of the screen is only drawn here. It is never kept or sent anywhere, and Athena's own windows are not in it.
const VERTEX = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
const FRAGMENT = `precision highp float;
uniform sampler2D back; uniform vec2 size, box, at, span; uniform float radius, live, dpr, time, flare, turn, gap, dim, gold;
float shape(vec2 p0){ // Distance to the edge. Negative inside. With no gap it hangs from the top of the screen, with one it floats below it.
  bool left = turn > .5; // The same shape, but hanging from the left edge.
  vec2 p = left ? p0.yx : p0, s = left ? size.yx : size, b = left ? box.yx : box;
  float free = clamp(gap / (4. * dpr), 0., 1.); // How far the drop has come loose.
  float top = mix(-radius, gap, free), low = gap + b.y;
  vec2 q = abs(p - vec2(s.x*.5, (top + low)*.5)) - vec2(b.x*.5, (low - top)*.5) + radius;
  float body = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - radius;
  // The two small curves where it meets the top of the screen.
  float f = flare * (1. - free), side = abs(p.x - s.x*.5) - b.x*.5;
  float curve = (f > .5 && side >= 0. && side <= f && p.y <= f) ? f - length(vec2(f - side, f - p.y)) : 1e3;
  return min(body, curve);
}
vec3 screen(vec2 px){ return texture2D(back, clamp(at + px / size * span, vec2(.001), vec2(.999))).rgb; }
vec3 soft(vec2 px, float r){
  vec3 c = vec3(0.); float w = 0.;
  for (int i = 0; i < 24; i++) { float a = float(i) * 2.39996, d = sqrt((float(i) + .5) / 24.) * r; float k = 1. - .5 * d / r; c += screen(px + vec2(cos(a), sin(a)) * d) * k; w += k; }
  return c / w;
}
void main(){
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  float d = shape(p), e = 1.;
  float cover = clamp(.5 - d, 0., 1.);
  // A soft shadow lifts it off whatever is behind it.
  float under = shape(p - vec2(0., 2.5 * dpr)), lift = clamp(gap / (7. * dpr), 0., 1.);
  float shadow = lift * .34 * exp(-pow(max(under, 0.) / (6.5 * dpr), 1.4));
  if (cover <= 0.) { gl_FragColor = vec4(0., 0., 0., shadow); return; }
  vec2 n = vec2(shape(p + vec2(e, 0.)) - shape(p - vec2(e, 0.)), shape(p + vec2(0., e)) - shape(p - vec2(0., e)));
  n = length(n) > .001 ? normalize(n) : vec2(0.);
  float thick = mix(13., 17., dim) * dpr;
  float depth = clamp(-d / thick, 0., 1.), rim = 1. - depth;
  float bend = pow(rim, 2.);                        // Flat in the middle, steep at the edge, like the edge of a lens.
  vec2 push = -n * bend * mix(26., 34., dim) * dpr;
  float y = clamp((p.y - gap) / box.y, 0., 1.);
  float blur = mix(mix(1.6, 9., dim), 1.2, bend) * dpr; // The small island is clear. Behind words it is frosted.
  vec3 c = mix(vec3(.74, .77, .82), vec3(.40, .43, .48), smoothstep(0., 1., y)); // Without a picture: plain silver glass.
  if (live > .01) { // The colours part a little at the edge, as they do in thick glass.
    vec3 near = soft(p + push, blur);
    if (bend > .02) { near.r = mix(near.r, screen(p + push * .84).r, bend * .7); near.b = mix(near.b, screen(p + push * 1.18).b, bend * .7); }
    c = mix(c, near, live);
  }
  float lum = dot(c, vec3(.3, .59, .11));
  c = mix(vec3(lum), c, mix(.80, .55, dim));
  c = mix(c, vec3(.80, .84, .90), .10 * (1. - dim));   // A breath of silver.
  c *= mix(vec3(1.), vec3(.95, .975, 1.02), .8);
  // Behind the voice lines it is a little darker, behind words much more, so they can be read over anything.
  float now = dot(c, vec3(.3, .59, .11));
  c *= mix(1., mix(.46, .25, dim) / max(now, mix(.46, .25, dim)), mix(.55, .9, dim));
  c = mix(c, vec3(.13, .145, .17), .42 * dim);
  c = mix(c, c * vec3(1., .80, .42) + vec3(.10, .065, .0), gold * .75); // It needs the person: warm gold.
  c += vec3(.92, .96, 1.) * mix(.10, .05, dim) * pow(1. - y, 2.);
  // Light from the upper left on the rim, and its echo at the lower right.
  float edge = smoothstep(1.6 * dpr, 0., abs(d + .9 * dpr));
  float facing = dot(n, normalize(vec2(-.5, -.86)));
  float shine = pow(max(facing, 0.), 1.8) * .95 + pow(max(-facing, 0.), 2.2) * .75 + .20;
  c += edge * shine * mix(vec3(.96, .98, 1.), vec3(1., .88, .58), gold);
  c += pow(rim, 4.) * vec3(.80, .86, .95) * .16;
  c += smoothstep(3.6 * dpr, 0., abs(d + 5. * dpr)) * pow(max(facing, 0.), 3.) * .13; // A second, softer line inside the rim.
  float sweep = exp(-pow((p.x - p.y * .7 - time * (size.x + 260. * dpr) + 130. * dpr) / (46. * dpr), 2.)); // One slow glint when the glass changes shape.
  c += sweep * vec3(.95, .98, 1.) * .16 * step(.001, time) * step(time, .999);
  gl_FragColor = vec4(c * cover, cover + shadow * (1. - cover));
}`;

class Glass {
  constructor(canvas, { left = false } = {}) {
    this.canvas = canvas;
    this.left = left;
    this.live = 0;
    this.box = { width: 0, height: 0, radius: 22, gap: 0, dim: 1, gold: 0 };
    this.glint = 0;
    // The graphics card can take its memory back, for example after sleep. Then plain silver stands in until it returns.
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.gl = null; this.plain(true); });
    canvas.addEventListener('webglcontextrestored', () => { this.start(); this.draw(); if (this.place) this.watch(this.place); });
    this.start();
  }
  plain(on) { document.documentElement.classList.toggle('plain', on); }
  start() {
    const { canvas } = this;
    const gl = (this.gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false }));
    if (!gl) { this.plain(true); return; }
    const part = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, part(gl.VERTEX_SHADER, VERTEX)); gl.attachShader(prog, part(gl.FRAGMENT_SHADER, FRAGMENT)); gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([120, 126, 136]));
    this.u = Object.fromEntries(['size', 'box', 'at', 'span', 'radius', 'live', 'dpr', 'time', 'flare', 'turn', 'gap', 'dim', 'gold'].map((n) => [n, gl.getUniformLocation(prog, n)]));
    this.plain(false);
    this.piece = document.createElement('canvas').getContext('2d', { alpha: false });
  }
  // The size of the panel itself, inside the window.
  // gap: how far it floats below the edge. dim: 0 for clear glass, 1 for glass behind words. gold: 1 when it needs the person.
  shape(width, height, radius, { gap = 0, dim = 1, gold = 0 } = {}) { this.box = { width, height, radius, gap, dim, gold }; this.draw(); }
  shimmer() { this.glint = performance.now(); this.wake(); }
  wake() { if (this.awake) return; this.awake = true; const go = () => { this.draw(); if (performance.now() - this.glint < 900) requestAnimationFrame(go); else { this.awake = false; this.glint = 0; this.draw(); } }; requestAnimationFrame(go); }

  // Watches the display that the bar is on. place() gives the window and the display, in the same units.
  async watch(place) {
    this.place = place;
    if (this.stream || !this.gl || this.opening) return;
    this.opening = true;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 24, max: 30 }, cursor: 'never' }, audio: false });
      if (!this.place) { stream.getTracks().forEach((t) => t.stop()); return; }
      this.stream = stream;
      this.video ||= Object.assign(document.createElement('video'), { muted: true });
      this.video.srcObject = stream;
      stream.getVideoTracks()[0].onended = () => this.rest();
      await this.video.play();
      const next = () => { if (this.stream !== stream) return; this.draw(); this.video.requestVideoFrameCallback(next); };
      this.video.requestVideoFrameCallback(next);
    } catch { this.rest(); } finally { this.opening = false; }
  }
  rest() { this.place = null; const s = this.stream; this.stream = null; s?.getTracks().forEach((t) => t.stop()); this.draw(); }

  draw() {
    const { gl, u, canvas, box, video } = this;
    if (!gl || !box.width) return;
    const dpr = devicePixelRatio || 1, W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    let live = 0;
    const t = performance.now();
    if (this.stream && video?.videoWidth && this.place) {
      const { win, screen: s } = this.place(), k = video.videoWidth / s.width, pad = 40;
      // Only the part behind the bar is used, with a little around it for the bent edges.
      const x = win.x - s.x - pad, y = win.y - s.y - pad, w = innerWidth + pad * 2, h = innerHeight + pad * 2;
      const c = this.piece.canvas, cw = Math.max(2, Math.round(w / 2)), ch = Math.max(2, Math.round(h / 2)); // Half size is plenty under a blur.
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      // Above the top of the screen there is nothing, so the top rows are stretched over it.
      if (y < 0) this.piece.drawImage(video, x * k, 0, w * k, 2, 0, 0, cw, (-y / h) * ch + 1);
      this.piece.drawImage(video, x * k, Math.max(0, y) * k, w * k, (h + Math.min(0, y)) * k, 0, (Math.max(0, -y) / h) * ch, cw, ch - (Math.max(0, -y) / h) * ch);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, c);
      gl.uniform2f(u.at, pad / w, pad / h); gl.uniform2f(u.span, innerWidth / w, innerHeight / h);
      // It fades in, so the change from plain glass is not a jump.
      live = this.live = Math.min(1, this.live + Math.min(0.15, (t - (this.last || t)) / 220 + 0.02));
      if (live < 1 && !this.fading) { this.fading = true; requestAnimationFrame(() => { this.fading = false; this.draw(); }); }
    } else this.live = 0;
    this.last = t;
    gl.viewport(0, 0, W, H);
    gl.uniform2f(u.size, W, H); gl.uniform2f(u.box, box.width * dpr, box.height * dpr);
    gl.uniform1f(u.radius, Math.min(box.radius, box.height / 2, box.width / 2) * dpr); gl.uniform1f(u.flare, Math.min(14, (this.left ? box.width : box.height) * 0.8) * dpr); gl.uniform1f(u.turn, this.left ? 1 : 0);
    gl.uniform1f(u.gap, box.gap * dpr); gl.uniform1f(u.dim, box.dim); gl.uniform1f(u.gold, box.gold);
    gl.uniform1f(u.live, live); gl.uniform1f(u.dpr, dpr); gl.uniform1f(u.time, this.glint ? Math.min(1, (performance.now() - this.glint) / 850) : 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
window.Glass = Glass;
