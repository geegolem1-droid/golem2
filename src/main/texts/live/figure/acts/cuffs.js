// He sets his cuff straight.
import { TIP } from '/live/figure/body.js';
const arm = (y, x = 0) => ({ at: [-8 + x, y, 11], f: [0.78, 0.30, 0.55], p: [0.34, -0.93, 0.02], grip: 'rest', pole: [-0.9, -0.55, -0.1] }), pull = d => ({ in: 'foreR', at: [-65.2 - d, 37.6, -17.0], tip: TIP.pinch, free: true, f: [-0.80, -0.36, -0.48], p: [-0.10, -0.70, -0.71], grip: 'pinch', pole: [0.9, -0.45, 0] });
export default { name: 'Straightens his cuff', secs: 5.2,
  R: [[1.0, arm(17)], [1.9, arm(17)], [2.2, arm(17.6, -0.8)], [2.8, arm(17.4)], [3.4, arm(17.2)], [5.0, null]], L: [[1.2, pull(0)], [1.8, pull(0)], [2.2, pull(1.1)], [2.5, pull(0.2)], [2.9, pull(1.1)], [3.3, pull(0.5)], [5.0, null]],
  head: [[1.0, [13, 8, 0]], [3.0, [12, 9, 2]], [3.8, [0, 0, 0]], [5.0, null]], gaze: [[1.0, [-6, -14]], [3.0, [-6, -14]], [3.7, [0, 0]], [5.0, null]], face: [[1.2, { frown: 0.2, smile: 0.1 }], [3.6, { smile: 0.5, frown: 0 }], [5.0, null]] };
