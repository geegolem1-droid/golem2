// He turns to his laptop and types a few words with one hand.
import { GRIPS } from '/live/figure/body.js';
const type = T => { const g = { ...GRIPS.palm }; ['one', 'two', 'three', 'four'].forEach((f, i) => { g[f] = [22 - Math.max(0, Math.sin(T * (11 + i * 2.3) + i * 2)) ** 3 * 14, 30]; }); return { at: [29 + Math.sin(T * 2.1) * 1.1, 6.6, -1.5 + Math.sin(T * 1.7) * 0.5], f: [0.42, -0.14, 0.90], p: [0, -1, -0.12], grip: g, pole: [0.8, -0.5, -0.45] }; };
export default { name: 'Types on his laptop', secs: 7,
  L: [[1.2, type], [4.9, type], [6.6, null]], chest: [[1.3, [2, 14, 0]], [4.9, [2, 14, 0]], [6.6, null]], head: [[1.2, [9, 27, 0]], [4.9, [8, 25, 0]], [5.5, [0, 6, 0]], [6.8, null]], gaze: [[0.9, [14, -8]], [3.0, [10, -11]], [4.8, [12, -7]], [5.4, [0, 0]], [6.8, null]], face: [[1.4, { frown: 0.3, brow: 0, smile: 0.05 }], [4.8, { frown: 0.2, brow: 0.2, smile: 0.2 }], [5.8, { smile: 0.4, frown: 0 }], [7.0, null]] };
