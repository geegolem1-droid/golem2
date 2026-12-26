var { matchControl } = require('./uia');
var BIG = /* @__PURE__ */ new Set(["Document", "Edit", "ListItem", "TreeItem", "DataItem", "Slider"]);
var inside = (c, x2, y) => x2 >= c.x && y >= c.y && x2 < c.x + c.w && y < c.y + c.h;
var gap = (c, x2, y) => Math.hypot(Math.max(c.x - x2, 0, x2 - (c.x + c.w - 1)), Math.max(c.y - y, 0, y - (c.y + c.h - 1)));
var middle = (c) => ({ x: c.x + c.w / 2, y: c.y + c.h / 2 });
var sameSpot = (a, b) => {
  const m2 = middle(a), n = middle(b);
  return inside(a, n.x, n.y) || inside(b, m2.x, m2.y);
};
var NEAR = 160;
var EDGE = 14;
function spotIn(c, x2, y) {
  if (!BIG.has(c.type) || !inside(c, x2, y)) return middle(c);
  const pad = Math.min(6, c.w / 4, c.h / 4);
  return { x: Math.min(c.x + c.w - pad, Math.max(c.x + pad, x2)), y: Math.min(c.y + c.h - pad, Math.max(c.y + pad, y)) };
}
function aimAt(controls, x2, y, target) {
  const real = controls.filter((c) => c.w && c.type !== "Document");
  if (target) {
    const named = matchControl(real.filter((c) => gap(c, x2, y) <= NEAR), target).filter((c) => c.score >= 50);
    const best = named.filter((c) => c.score >= named[0].score - 5).sort((a, b) => gap(a, x2, y) - gap(b, x2, y) || a.w * a.h - b.w * b.h)[0];
    if (best) return { ...spotIn(best, x2, y), control: best, sure: true };
  }
  const under = real.filter((c) => inside(c, x2, y)).sort((a, b) => a.w * a.h - b.w * b.h)[0];
  if (target && under?.name && !BIG.has(under.type)) return { x: x2, y, control: under, sure: false };
  if (under) return { ...spotIn(under, x2, y), control: under, sure: !target || BIG.has(under.type) || !under.name };
  const close = real.map((c) => ({ c, d: gap(c, x2, y) })).filter((n) => n.d <= EDGE).sort((a, b) => a.d - b.d);
  if (!target && close.length && (close.length === 1 || close[1].d - close[0].d > 4)) return { ...middle(close[0].c), control: close[0].c, sure: true };
  return { x: x2, y, control: null, sure: false };
}
module.exports = { aimAt, sameSpot, middle, inside };
