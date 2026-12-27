// Finds the QR codes in a picture. The decoder reads one code at a time and misses small ones in a big screen,
// so this looks at the whole picture first, then closer at one part after another, and covers what it has already read.
(function (root) {
  const decode = root.jsQR || (typeof require === 'function' ? require('./jsqr.js') : null);
  // One part of a picture, bigger or smaller. scale 0.5 averages, 2 fills in between.
  function part({ data, width, height }, x, y, w, h, scale) {
    const W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(h * scale)), out = new Uint8ClampedArray(W * H * 4);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      let sum = 0;
      if (scale < 1) {
        const n = Math.round(1 / scale), a = Math.min(width - n, x + Math.floor(i / scale)), b = Math.min(height - n, y + Math.floor(j / scale));
        for (let q = 0; q < n; q++) for (let p = 0; p < n; p++) { const k = ((b + q) * width + a + p) * 4; sum += data[k] * 0.3 + data[k + 1] * 0.59 + data[k + 2] * 0.11; }
        sum /= n * n;
      } else {
        const fx = Math.min(width - 1, x + i / scale), fy = Math.min(height - 1, y + j / scale), a = Math.floor(fx), b = Math.floor(fy), u = fx - a, v = fy - b;
        const at = (p, q) => { const k = (Math.min(height - 1, q) * width + Math.min(width - 1, p)) * 4; return data[k] * 0.3 + data[k + 1] * 0.59 + data[k + 2] * 0.11; };
        sum = scale === 1 ? at(a, b) : (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v;
      }
      const k = (j * W + i) * 4;
      out[k] = out[k + 1] = out[k + 2] = sum; out[k + 3] = 255;
    }
    return { data: out, width: W, height: H };
  }
  function findCodes(image, { quick = false, most = 6, budget = 5500 } = {}) {
    const { width: W, height: H } = image, px = { data: new Uint8ClampedArray(image.data), width: W, height: H };
    const found = [], start = Date.now(), late = () => Date.now() - start > budget;
    const look = (x, y, w, h, scale) => {
      for (let n = 0; n < most && found.length < most && !late(); n++) {
        const p = part(px, x, y, w, h, scale), code = decode(p.data, p.width, p.height, { inversionAttempts: 'attemptBoth' });
        if (!code) return;
        const at = Object.values(code.location).filter((c) => c && Number.isFinite(c.x));
        const xs = at.map((c) => x + c.x / scale), ys = at.map((c) => y + c.y / scale);
        const box = { x: Math.max(0, Math.floor(Math.min(...xs) - 3)), y: Math.max(0, Math.floor(Math.min(...ys) - 3)), right: Math.min(W, Math.ceil(Math.max(...xs) + 3)), bottom: Math.min(H, Math.ceil(Math.max(...ys) + 3)) };
        for (let j = box.y; j < box.bottom; j++) for (let i = box.x; i < box.right; i++) { const k = (j * W + i) * 4; px.data[k] = px.data[k + 1] = px.data[k + 2] = 128; }
        const text = (code.data || '').replace(/\0+$/, '');
        // A code the decoder misread comes back empty. It is covered all the same, so the search goes on.
        if (text && !found.some((f) => f.text === text)) found.push({ text, x: box.x / W, y: box.y / H, width: (box.right - box.x) / W, height: (box.bottom - box.y) / H });
      }
    };
    if (Math.max(W, H) > 1200) look(0, 0, W, H, 0.5);
    look(0, 0, W, H, 1);
    if (quick && found.length) return found;
    if (quick) { look(W >> 2, H >> 2, W >> 1, H >> 1, 1); return found; }
    // Closer, in parts that overlap by more than a small code is wide.
    for (const [size, scale] of [[720, 1], [360, 2]]) {
      const step = size * 0.65;
      for (let y = 0; y < H - size * 0.35 || !y; y += step) for (let x = 0; x < W - size * 0.35 || !x; x += step) {
        if (late() || found.length >= most) return found;
        const a = Math.round(Math.max(0, Math.min(x, W - size))), b = Math.round(Math.max(0, Math.min(y, H - size)));
        look(a, b, Math.min(size, W), Math.min(size, H), scale);
      }
      if (found.length) break;
    }
    return found;
  }
  root.findCodes = findCodes;
  if (typeof module === 'object') module.exports = { findCodes, part };
})(typeof window === 'undefined' ? globalThis : window);
