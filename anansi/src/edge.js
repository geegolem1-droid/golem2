// When the big view is open. The mouse has to be pressed against the very top of the screen, on Athena's tab,
// and stay there for a moment. That is the only thing that opens it, and moving the mouse away closes it.
var HOLD_MS = 400; // Long enough that passing by, closing a window or picking a browser tab does nothing.
var SLIDE = 14; // Moving sideways along the edge is on the way to something else.
var LEAVE_MS = 450; // A short slip off the panel does not close it.
var TYPING_MS = 3000; // Nor does a mouse that is pushed aside in the middle of a word.
var AROUND = 8;

var EdgePush = class {
  constructor() { this.since = 0; this.spent = false; this.x = 0; }
  // tab: { left, right, top } in the same pixels as x and y. True once for every push.
  tick({ x, y, pressed, busy }, tab, now = Date.now()) {
    const there = y <= tab.top && x >= tab.left && x <= tab.right;
    if (!there) { this.since = 0; this.spent = false; return false; }
    // Dragging a window along the top is not a push. While Athena itself has the pointer, nothing counts.
    if (pressed) { this.spent = true; return false; }
    if (busy) { this.since = 0; return false; }
    if (!this.since || Math.abs(x - this.x) > SLIDE) { this.since = now; this.x = x; }
    if (this.spent || now - this.since < HOLD_MS) return false;
    this.spent = true;
    return true;
  }
};

var BigView = class {
  constructor() { this.open = false; this.push = new EdgePush(); this.left = 0; }
  // bar: { left, right, top, bottom }, the panel as it is now. Says 'open' or 'close' once when that changes.
  tick(mouse, bar, now = Date.now()) {
    const pushed = this.push.tick(mouse, bar, now);
    if (!this.open) {
      if (!pushed) return null;
      this.open = true;
      this.left = 0;
      return 'open';
    }
    const over = mouse.x >= bar.left - AROUND && mouse.x <= bar.right + AROUND && mouse.y >= bar.top - AROUND && mouse.y <= bar.bottom + AROUND;
    if (over || mouse.pressed || mouse.busy || now - (mouse.typedAt || 0) < TYPING_MS) { this.left = 0; return null; }
    this.left ||= now;
    if (now - this.left < LEAVE_MS) return null;
    return this.close();
  }
  close() {
    if (!this.open) return null;
    this.open = false;
    this.left = 0;
    this.push.spent = true; // The mouse has to leave the edge before it can open again.
    return 'close';
  }
};
module.exports = { EdgePush, BigView, HOLD_MS, LEAVE_MS, TYPING_MS };
