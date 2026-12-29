// He picks up his pen and writes a line.
import { TIP } from '/live/figure/body.js';
const body = [-0.42, 0.74, -0.52], write = T => { const t = T - 1.9, x = -12.5 + t * 3.1, k = Math.floor(t * 1.4) % 4 === 3 ? 0.7 : 0; return { at: [x + Math.sin(T * 17) * 0.28, 1.35 + k, 17.2 + Math.sin(T * 23) * 0.42 - x * 0.12], along: body }; };
const hold = { in: 'pen', at: [4.0, 0, 0], tip: TIP.pinch, free: true, f: [0.62, -0.42, 0.66], p: [0.30, -0.86, -0.42], grip: 'pen', pole: [-0.85, -0.3, -0.45] }, take = { ...hold, f: [0.35, -0.5, 0.79], p: [0.05, -0.86, -0.5] }, page = { at: [9.5, 2.5, 9], f: [-0.62, -0.10, 0.78], p: [0.02, -1, -0.1], grip: 'flat' };
export default { name: 'Writes a note', secs: 8.2, straight: ['pen'],
  pen: [[1.0, null], [1.9, write], [5.6, write], [7.2, null]], R: [[1.0, take], [1.9, hold], [5.6, hold], [7.2, take], [8.2, null]], L: [[1.3, page], [6.2, page], [7.6, null]],
  head: [[1.6, [15, 6, 0]], [3.8, [16, 1, 1]], [5.4, [15, -3, 0]], [6.4, [0, 0, 0]], [7.6, null]], spine: [[1.6, [6, 0, 0]], [5.6, [6, 0, 0]], [7.4, null]], gaze: [[1.4, [6, -16]], [5.4, [-6, -16]], [6.2, [0, 0]], [7.6, null]], face: [[1.6, { frown: 0.35, brow: 0 }], [5.6, { frown: 0.3 }], [6.6, { smile: 0.4 }], [8.0, null]] };
