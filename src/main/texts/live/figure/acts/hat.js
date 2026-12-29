// He takes the brim of his hat and tips it.
import { TIP } from '/live/figure/body.js';
const brim = { in: 'hat', at: [-10.5, 65.6, 3.2], tip: TIP.pinch, f: [0.42, 0.72, -0.55], p: [0.42, -0.55, -0.72], grip: 'pinch', pole: [-0.95, -0.3, 0.1] };
export default { name: 'Tips his hat', secs: 4.2,
  R: [[1.05, brim], [2.7, brim], [4.2, null]], hat: [[1.05, { at: [0, 0, 0], deg: [0, 0, 0] }], [1.6, { at: [0, 0.5, 0.7], deg: [13, 0, 0] }], [2.0, { at: [0, 0.5, 0.7], deg: [13, 0, 0] }], [2.6, { at: [0, 0, 0], deg: [0, 0, 0] }]],
  head: [[1.0, [-1, 0, 0]], [1.65, [11, 3, 0]], [2.05, [11, 3, 0]], [2.8, [-2, 0, 0]], [3.8, null]], spine: [[1.0, [0, 0, 0]], [1.7, [5, 0, 0]], [2.8, [0, 0, 0]], [3.8, null]], face: [[1.2, { smile: 0.4 }], [1.8, { smile: 0.75, brow: 0.2 }], [3.0, { smile: 0.6 }], [4.2, null]] };
