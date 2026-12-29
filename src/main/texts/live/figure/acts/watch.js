// He draws the watch from the pocket of his vest, opens it, looks at the time and puts it back.
import { TIP } from '/live/figure/body.js';
const pocket = { in: 'spine', at: [4.6, 11.8, -9.5], deg: [60, 0, 20] }, show = { at: [-3.5, 22, 9], deg: [-38, 8, 0] }, take = { in: 'watch', at: [0, 0, 0], tip: TIP.pinch, free: true, f: [0.86, -0.42, -0.28], p: [0.1, 0.15, -0.98], grip: 'pinch', pole: [-0.9, -0.45, 0] }, palm = { in: 'watch', at: [0, -0.9, 0.3], tip: TIP.palm, f: [0.88, 0.05, 0.47], p: [0, 1, 0], grip: 'palm', pole: [-0.9, -0.5, 0] };
const shut = { in: 'watch', at: [0, 0.32, -2.6], deg: [0, 0, 0] }, open = { in: 'watch', at: [0, 0.32, -2.6], deg: [-112, 0, 0] };
export default { name: 'Checks his pocket watch', secs: 7.4, straight: ['cover'],
  watch: [[1.0, pocket], [2.3, show], [5.0, show], [6.3, pocket], [7.2, null]], cover: [[2.2, shut], [2.7, open], [4.6, open], [5.0, shut], [5.1, null]], R: [[1.0, take], [1.2, take], [2.3, palm], [5.0, palm], [6.3, take], [7.4, null]],
  head: [[1.0, [12, 3, 0]], [2.4, [14, -4, 0]], [4.6, [14, -4, 2]], [5.4, [0, 0, 0]], [7.0, null]], gaze: [[1.0, [0, -14]], [2.4, [-5, -15]], [4.6, [-5, -15]], [5.3, [0, 0]], [7.0, null]], face: [[2.6, { brow: 0, frown: 0.2 }], [3.6, { brow: 0.7, frown: 0 }], [5.4, { brow: 0.3, smile: 0.4 }], [7.2, null]] };
