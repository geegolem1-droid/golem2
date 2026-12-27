var SHAPES = ["circle", "box", "highlight", "arrow", "line", "pen", "text", "check", "cross"];
var SIZES = ["small", "medium", "large"];
var MAX_SHAPES = 80;
var MAX_POINTS = 400;
function readPoints(value) {
  if (typeof value === "string") return [...value.matchAll(/(-?[\d.]+)\s*,\s*(-?[\d.]+)/g)].map((m2) => [Number(m2[1]), Number(m2[2])]);
  return Array.isArray(value) ? value.map((p) => Array.isArray(p) ? [Number(p[0]), Number(p[1])] : [Number(p?.x), Number(p?.y)]) : [];
}
function readShapes(a, point) {
  let list = [a];
  if (a.shapes_json) {
    try {
      list = typeof a.shapes_json === "string" ? JSON.parse(a.shapes_json) : a.shapes_json;
    } catch {
      throw new Error("shapes_json is not valid JSON");
    }
    if (!Array.isArray(list) || !list.length || list.length > MAX_SHAPES) throw new Error(`Give 1 to ${MAX_SHAPES} shapes`);
  }
  return list.map((s2, i2) => {
    const which = list.length > 1 ? `Shape ${i2 + 1}: ` : "";
    if (!SHAPES.includes(s2?.shape)) throw new Error(`${which}shape must be one of ${SHAPES.join(", ")}`);
    const out = { shape: s2.shape, text: String(s2.text || "").slice(0, 600), color: String(s2.color || a.color || ""), size: SIZES.includes(s2.size || a.size) ? s2.size || a.size : "medium", fill: !!s2.fill };
    if (s2.shape === "pen") {
      const points = readPoints(s2.points).slice(0, MAX_POINTS);
      if (points.length < 2) throw new Error(`${which}a pen line needs at least two points`);
      out.points = points.map(([x2, y]) => point(x2, y));
      return out;
    }
    if (s2.shape === "text" && !out.text) throw new Error(`${which}give the text to write`);
    if (s2.shape === "line" && (s2.x2 === void 0 || s2.y2 === void 0)) throw new Error(`${which}a line needs x2 and y2`);
    Object.assign(out, point(s2.x, s2.y));
    if (["circle", "box", "highlight"].includes(s2.shape) && (s2.width || s2.height)) {
      const far = point(Number(s2.x) + Number(s2.width || s2.height), Number(s2.y) + Number(s2.height || s2.width));
      Object.assign(out, { width: Math.abs(far.x - out.x), height: Math.abs(far.y - out.y) });
    }
    if (["arrow", "line"].includes(s2.shape) && s2.x2 !== void 0 && s2.y2 !== void 0) {
      const end = point(s2.x2, s2.y2);
      Object.assign(out, { x2: end.x, y2: end.y });
    }
    return out;
  });
}
module.exports = { readShapes, SHAPES, SIZES };
