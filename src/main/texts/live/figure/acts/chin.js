// He rests his chin on his hand.
import { TIP } from '/live/figure/body.js';
const fist = { in: 'head', at: [2.2, 45.0, -3.4], tip: TIP.knuckles, f: [-0.42, 0.86, -0.28], p: [-0.35, -0.42, -0.84], grip: 'fist', pole: [0.55, -0.9, 0.2] };
export default { name: 'Rests his chin on his hand', secs: 7.6, quiet: true,
  L: [[1.4, fist], [5.8, fist], [7.6, null]], spine: [[1.4, [7, 3, -4]], [5.8, [7, 3, -4]], [7.4, null]], head: [[1.4, [1, 4, 7]], [3.6, [0, 1, 8]], [5.8, [1, 4, 7]], [7.2, null]], face: [[1.6, { smile: 0.3, brow: 0.2, frown: 0 }], [3.8, { smile: 0.55, brow: 0.3, frown: 0 }], [5.8, { smile: 0.3, frown: 0 }], [7.4, null]] };
