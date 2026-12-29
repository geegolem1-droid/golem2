// He takes the papers in both hands and taps them straight on the desk.
import { TIP } from '/live/figure/body.js';
const side = m => ({ in: 'page', at: [-m * 8.4, 0.4, 0.5], tip: TIP.palm, f: [m * 0.12, -0.12, 0.98], p: [m, 0, -0.1], grip: 'palm', pole: [-m * 0.95, -0.4, -0.2] }), up = (y, turn = 0) => ({ at: [0, y, 9], deg: [-80, 0, turn] });
export default { name: 'Straightens his papers', secs: 6.4,
  page: [[1.1, null], [2.1, up(14)], [2.35, up(11.4)], [2.6, up(13.4)], [2.85, up(11.4)], [3.1, up(13.4, 2)], [3.35, up(11.4)], [3.7, up(11.4)], [5.0, null]], R: [[1.1, side(1)], [5.0, side(1)], [6.4, null]], L: [[1.1, side(-1)], [5.0, side(-1)], [6.4, null]],
  head: [[1.1, [12, 0, 0]], [2.2, [6, 0, 0]], [3.7, [5, 0, 0]], [4.8, [11, 0, 0]], [6.0, null]], gaze: [[1.0, [0, -14]], [2.2, [0, -8]], [3.6, [0, -2]], [4.8, [0, -12]], [6.0, null]] };
