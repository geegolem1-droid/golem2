var LONG_SIDE = 1366;
var overlap = (a, b) => {
  const x2 = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const width = Math.min(a.x + a.width, b.x + b.width) - x2;
  const height = Math.min(a.y + a.height, b.y + b.height) - y;
  return width > 0 && height > 0 ? { x: x2, y, width, height } : null;
};
var area = (r2) => r2 ? r2.width * r2.height : 0;
var contains = (a, b) => b.x >= a.x && b.y >= a.y && b.x + b.width <= a.x + a.width && b.y + b.height <= a.y + a.height;
var Displays2 = class {
  // read() lists the displays as { id, primary, name, bounds in real screen pixels }.
  constructor(read) {
    this.read = read;
    this.viewing = 1;
    this.shown = 1;
    this.sizes = /* @__PURE__ */ new Map();
    this.frontKey = "";
    this.refresh();
  }
  refresh() {
    const was = this.list?.map((d) => [d.n, d.id, JSON.stringify(d.bounds)].join()).join(";");
    const viewed = this.list?.[this.viewing - 1]?.id;
    const shown = this.list?.[this.shown - 1]?.id;
    this.list = this.read().sort((a, b) => b.primary - a.primary || a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y).map((d, i2) => ({ ...d, n: i2 + 1 }));
    const find = (id) => this.list.find((d) => d.id === id)?.n || 1;
    this.viewing = find(viewed);
    this.shown = find(shown);
    if (was !== this.list.map((d) => [d.n, d.id, JSON.stringify(d.bounds)].join()).join(";")) {
      this.sizes.clear();
      this.frontKey = "";
    }
  }
  get(n) {
    const d = this.list[(n === void 0 || n === null || n === "" ? this.shown : Number(n)) - 1];
    if (!d) throw new Error(`There is no display ${n}. Connected: ${this.list.map((x2) => x2.n).join(", ")}`);
    return d;
  }
  // Where a display is and how big its picture was, to turn positions in the picture into places on the screen.
  place(n) {
    const d = this.get(n);
    const scale = Math.min(1, LONG_SIDE / Math.max(d.bounds.width, d.bounds.height));
    const size = this.sizes.get(d.n) || { width: Math.round(d.bounds.width * scale), height: Math.round(d.bounds.height * scale) };
    return { n: d.n, bounds: d.bounds, width: size.width, height: size.height };
  }
  nearest(x2, y) {
    const away = ({ bounds: b }) => Math.hypot(Math.max(b.x - x2, 0, x2 - (b.x + b.width - 1)), Math.max(b.y - y, 0, y - (b.y + b.height - 1)));
    return this.list.reduce((best, d) => away(d) < away(best) ? d : best);
  }
  // Displays of different sizes leave gaps the pointer cannot enter.
  clamp(x2, y) {
    const { bounds: b } = this.nearest(x2, y);
    return { x: Math.min(b.x + b.width - 1, Math.max(b.x, Math.round(x2))), y: Math.min(b.y + b.height - 1, Math.max(b.y, Math.round(y))) };
  }
  // The display that shows most of a window.
  ofRect(rect) {
    if (!rect) return null;
    const best = this.list.reduce((a, d) => area(overlap(d.bounds, rect)) > area(overlap(a.bounds, rect)) ? d : a);
    return overlap(best.bounds, rect) ? best.n : null;
  }
  // Moves on when a different window comes to the front, or the front window goes to another display.
  follow(hwnd, rect) {
    const n = this.ofRect(rect);
    if (!n) return;
    const key = `${hwnd}:${n}`;
    if (key !== this.frontKey) {
      this.frontKey = key;
      this.viewing = n;
    }
  }
  // True if any part of a private window can be seen on this display. windows are listed from front to back.
  showsPrivate(n, windows, isPrivate) {
    const { bounds } = this.get(n);
    const above = [];
    for (const w of windows) {
      const seen = overlap(bounds, w.rect);
      if (!seen) continue;
      if (isPrivate(w)) {
        if (!above.some((r2) => contains(r2, seen))) return true;
      } else if (!w.seeThrough) above.push(w.rect);
    }
    return false;
  }
  describe() {
    const main = this.list[0].bounds;
    return this.list.map((d) => {
      const b = d.bounds;
      const side = d.n === 1 ? "main" : b.x >= main.x + main.width ? "right of the main one" : b.x + b.width <= main.x ? "left of the main one" : b.y < main.y ? "above the main one" : b.y >= main.y + main.height ? "below the main one" : "overlapping the main one";
      return { n: d.n, id: d.id, name: d.name, side, width: b.width, height: b.height, looking: d.n === this.viewing };
    });
  }
};
var BROWSER = /^(chrome|msedge|firefox|brave|opera|vivaldi|arc|zen|librewolf|chromium)$/i;
function pickWindow(windows, front, spec, { browser = false } = {}) {
  const text = String(spec ?? "").toLowerCase().trim();
  const list = browser ? windows.filter((w) => BROWSER.test(w.process)) : windows;
  const others = list.filter((w) => w.hwnd !== front?.hwnd);
  const here = windows.find((w) => w.hwnd === front?.hwnd)?.display;
  let m2;
  if (m2 = /^w(\d+)$/.exec(text)) return windows.find((w) => w.id === Number(m2[1])) || null;
  if (!text || /^(this|front|current)( window)?$/.test(text)) return list.find((w) => w.hwnd === front?.hwnd) || list[0] || null;
  if (m2 = /^(?:display|monitor|screen) (\d+)$/.exec(text)) return list.find((w) => w.display === Number(m2[1])) || null;
  if (/\b(other|second|next|another)\b.*\b(display|monitor|screen)\b/.test(text)) return others.find((w) => w.display !== here) || null;
  if (/^(my |the )?(other|second|next|another|previous)( one| \w+)?( window)?$/.test(text)) return others.find((w) => w.process === front?.process) || others[0] || null;
  const score = (w) => {
    const t2 = w.title.toLowerCase(), p = w.process.toLowerCase();
    return t2 === text || p === text ? 3 : t2.startsWith(text) || t2.endsWith(text) ? 2 : t2.includes(text) ? 1 : 0;
  };
  return list.map((w) => ({ w, s: score(w) })).filter((x2) => x2.s).sort((a, b) => b.s - a.s)[0]?.w || null;
}
module.exports = { Displays: Displays2, LONG_SIDE, pickWindow, BROWSER };
