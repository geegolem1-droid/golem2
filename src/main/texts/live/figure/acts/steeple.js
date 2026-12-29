// He puts his fingertips together.
import { TIP } from '/live/figure/body.js';
const hand = (m, y, gap = 0) => ({ at: [-m * (0.35 + gap), y, 6], tip: TIP.tips, f: [m * 0.52, 0.84, 0.16], p: [m * 0.84, -0.52, 0.08], grip: 'steeple', pole: [-m * 0.9, -0.55, -0.1] }), keys = m => [[1.3, hand(m, 31)], [2.4, hand(m, 31)], [2.7, hand(m, 30.6, 0.9)], [2.95, hand(m, 31)], [3.25, hand(m, 30.6, 0.9)], [3.5, hand(m, 31)], [5.6, hand(m, 30)], [7.0, null]];
export default { name: 'Puts his fingertips together', secs: 7,
  R: keys(1), L: keys(-1), head: [[1.4, [2, 0, 0]], [3.6, [1, -4, 3]], [5.6, [3, 0, 0]], [6.8, null]], spine: [[1.4, [-2, 0, 0]], [5.6, [-2, 0, 0]], [6.9, null]], face: [[1.5, { frown: 0.25, smile: 0.2 }], [5.4, { frown: 0.1, smile: 0.45 }], [6.8, null]] };
