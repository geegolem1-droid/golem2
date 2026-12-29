// He takes a sip of his coffee. Not while he talks: when he starts to, the mug goes back.
import { TIP } from '/live/figure/body.js';
const hold = { in: 'mug', at: [-6.4, 5.0, 0], tip: TIP.handle, f: [0.05, 0, 1], p: [1, 0, 0], grip: 'mug', pole: [-0.9, -0.45, 0] }, up = (lean, y, z) => ({ in: 'head', at: [-0.2, y, z], deg: [0, 52, 0], lean: [lean, 0, 0] });
export default { name: 'Sips his coffee', secs: 8.4, quiet: true,
  mug: [[1.4, null], [3.1, up(-10, 42.4, 7.2)], [3.6, up(-30, 44.6, 8.9)], [4.6, up(-36, 45.2, 9.0)], [5.1, up(-6, 41.6, 7.6)], [6.9, null]], R: [[1.4, hold], [6.9, hold], [8.0, null]],
  head: [[1.3, [4, -14, 0]], [3.0, [2, 0, 0]], [3.6, [-3, 0, 0]], [4.6, [-7, 0, 0]], [5.3, [0, 0, 0]], [6.8, [4, -12, 0]], [7.8, null]], gaze: [[1.2, [-14, -10]], [2.8, [0, -6]], [5.2, [0, 0]], [6.7, [-12, -8]], [7.8, null]], face: [[3.0, { round: 0.3 }], [3.6, { round: 0.5, lid: 0.45 }], [4.6, { round: 0.5, lid: 0.55 }], [5.4, { smile: 0.6, round: 0, lid: 0 }], [7.4, null]] };
