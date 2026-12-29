// He takes the knot of his scarf between two fingers and sets it straight.
import { TIP } from '/live/figure/body.js';
const knot = (x, y) => ({ in: 'chest', at: [x, y, -4.6], tip: TIP.pinch, f: [0.5, 0.78, -0.36], p: [0.35, 0.2, -0.92], grip: 'pinch', pole: [-0.9, -0.5, 0.1] }), tail = y => ({ in: 'chest', at: [1.8, y, -4.2], tip: TIP.pinch, f: [-0.62, 0.6, -0.5], p: [-0.42, 0.15, -0.9], grip: 'pinch', pole: [0.9, -0.5, 0.1] });
export default { name: 'Straightens his scarf', secs: 4.8,
  R: [[1.1, knot(-1.4, 38.4)], [1.7, knot(-1.4, 38.4)], [2.1, knot(-2.2, 39.3)], [2.6, knot(-0.7, 39.1)], [3.1, knot(-1.4, 38.9)], [4.8, null]],
  L: [[1.2, tail(28)], [1.8, tail(28)], [2.2, tail(26.4)], [3.0, tail(26.8)], [4.6, null]],
  head: [[1.1, [-7, 0, 0]], [2.1, [-8, 7, 3]], [2.7, [-7, -5, -3]], [3.3, [-3, 0, 0]], [4.6, null]], face: [[1.2, { brow: 0.4, smile: 0.1 }], [3.2, { brow: 0.2, smile: 0.5 }], [4.8, null]] };
