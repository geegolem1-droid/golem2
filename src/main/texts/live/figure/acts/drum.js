// His fingers drum on the desk, one after the other.
import { GRIPS } from '/live/figure/body.js';
const tap = T => { const g = { ...GRIPS.palm }, up = n => Math.max(0, Math.sin(T * 9.5 - n * 1.0)) ** 2 * 22; ['four', 'three', 'two', 'one'].forEach((f, i) => { g[f] = [30 - up(i), 26]; }); return { at: [-15.5, 6.4, 5.5], f: [0.72, -0.10, 0.69], p: [0.05, -1, -0.05], grip: g, pole: [-0.8, -0.35, -0.45] }; };
export default { name: 'Drums his fingers on the desk', secs: 4.6, R: [[0.7, tap], [3.4, tap], [4.6, null]], head: [[0.8, [0, 5, 5]], [3.2, [0, 7, 4]], [4.4, null]], face: [[0.8, { brow: 0.3, smile: 0.3 }], [3.4, { brow: 0.1, smile: 0.35 }], [4.6, null]] };
