// He strokes his beard and thinks.
import { TIP } from '/live/figure/body.js';
const at = (y, z) => ({ in: 'head', at: [0.4, y, z], tip: TIP.pinch, f: [0.40, 0.84, -0.36], p: [0.22, 0.28, -0.93], grip: 'pinch', pole: [-0.7, -0.75, 0.1] });
export default { name: 'Strokes his beard', secs: 6.2,
  R: [[1.2, at(46.6, -1.4)], [2.0, at(43.6, -1.2)], [2.6, at(46.6, -1.2)], [3.4, at(43.4, -1.0)], [4.0, at(45.4, -1.2)], [4.6, at(45.4, -1.2)], [6.2, null]],
  head: [[1.2, [1, -6, 4]], [2.6, [-2, -10, 5]], [4.4, [0, -6, 3]], [5.8, null]], gaze: [[1.5, [-14, 6]], [3.9, [-16, 7]], [4.5, [0, 0]], [5.8, null]], face: [[1.4, { frown: 0.4, brow: 0.1, smile: 0 }], [3.8, { frown: 0.45, brow: 0.2, smile: 0 }], [4.6, { frown: 0, brow: 0.6, smile: 0.4 }], [6.0, null]] };
