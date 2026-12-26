var FOLLOW_EVERY = 8;
var FIND_GAP_MS = 500;
var FIND_FOR_MS = 3 * 60 * 1e3;
var SAME_SPOT = 4;
var inside = (r2, x2, y, pad = 8) => x2 >= r2.x - pad && y >= r2.y - pad && x2 <= r2.x + r2.width + pad && y <= r2.y + r2.height + pad;
var Pointing2 = class {
  // deps: native, finder, isOwn(window), busy(), draw(item), erase(id), onEmpty()
  constructor(deps) {
    Object.assign(this, deps);
    this.items = [];
    this.seq = 0;
    this.ticks = 0;
    this.wasDown = false;
  }
  // item: { rect, text, step, keep, hwnd, control }
  show(item) {
    if (!item.keep) {
      for (const { id } of this.items) this.erase(id);
      this.items = [];
    }
    const win = item.hwnd ? this.native.windowAt(item.rect.x + item.rect.width / 2, item.rect.y + item.rect.height / 2) : null;
    const mine = { ...item, id: `point${++this.seq}`, shown: true, frame: item.hwnd ? this.native.rect(item.hwnd) : null, title: win?.hwnd === item.hwnd ? win?.title : void 0, born: Date.now(), nextFind: Date.now() + FIND_GAP_MS, misses: 0 };
    this.items.push(mine);
    this.draw(mine);
    return mine.id;
  }
  remove(id) {
    if (!this.items.some((i2) => i2.id === id)) return;
    this.items = this.items.filter((i2) => i2.id !== id);
    this.erase(id);
    if (!this.items.length) this.onEmpty?.();
  }
  clear() {
    for (const { id } of [...this.items]) this.remove(id);
  }
  // Called about 30 times a second.
  tick() {
    if (!this.items.length) {
      this.wasDown = true;
      return;
    }
    const down = this.native.isKeyDown(1);
    if (down && !this.wasDown) {
      const c = this.native.cursor();
      for (const i2 of [...this.items]) if (i2.shown && inside(i2.rect, c.x, c.y)) this.remove(i2.id);
    }
    this.wasDown = down;
    if (++this.ticks % FOLLOW_EVERY === 0) this.follow();
  }
  follow() {
    for (const i2 of [...this.items]) {
      if (!i2.hwnd) continue;
      const frame = this.native.rect(i2.hwnd);
      if (!frame) {
        this.remove(i2.id);
        continue;
      }
      let redraw = false;
      if (i2.frame && (frame.x !== i2.frame.x || frame.y !== i2.frame.y)) {
        i2.rect = { ...i2.rect, x: i2.rect.x + frame.x - i2.frame.x, y: i2.rect.y + frame.y - i2.frame.y };
        if (i2.control) i2.control = { ...i2.control, x: i2.control.x + frame.x - i2.frame.x, y: i2.control.y + frame.y - i2.frame.y };
        redraw = true;
      }
      if (i2.frame && (frame.width !== i2.frame.width || frame.height !== i2.frame.height)) i2.nextFind = 0;
      i2.frame = frame;
      const top = this.native.windowAt(i2.rect.x + i2.rect.width / 2, i2.rect.y + i2.rect.height / 2);
      if (top?.hwnd === i2.hwnd) {
        if (i2.title !== void 0 && top.title !== i2.title) {
          if (!i2.control) {
            this.remove(i2.id);
            continue;
          }
          i2.nextFind = 0;
        }
        i2.title = top.title;
        i2.pid = top.pid;
      }
      const shown = !top || top.hwnd === i2.hwnd || this.isOwn(top) || i2.pid !== void 0 && top.pid === i2.pid;
      if (shown !== i2.shown) {
        i2.shown = shown;
        redraw = true;
      }
      if (redraw) this.draw(i2);
      if (i2.control && shown && !this.finding && !this.busy() && Date.now() >= i2.nextFind && Date.now() - i2.born < FIND_FOR_MS) this.find(i2);
    }
  }
  // Looks the button up again, because scrolling moves it without moving the window.
  async find(i2) {
    this.finding = true;
    const started = Date.now();
    try {
      const all = (await this.finder.controls(i2.hwnd)).filter((c) => c.w);
      if (!this.items.includes(i2) || !all.length) return;
      const away = (c) => Math.hypot(c.x - i2.control.x, c.y - i2.control.y);
      const nearest = (list) => list.sort((a, b) => away(a) - away(b))[0];
      const now = nearest(all.filter((c) => c.name === i2.control.name && c.type === i2.control.type)) || nearest(all.filter((c) => c.type === i2.control.type && away(c) <= SAME_SPOT));
      if (!now) {
        if (++i2.misses >= 2) this.remove(i2.id);
        return;
      }
      i2.misses = 0;
      const moved = away(now) > 0 || now.w !== i2.control.w || now.h !== i2.control.h;
      i2.control = now;
      if (moved) {
        i2.rect = { x: now.x, y: now.y, width: now.w, height: now.h };
        this.draw(i2);
      }
    } catch {
    } finally {
      this.finding = false;
      i2.nextFind = Date.now() + Math.max(FIND_GAP_MS, (Date.now() - started) * 6);
    }
  }
};
module.exports = { Pointing: Pointing2 };
