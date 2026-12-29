// He leans back in his chair and folds his hands over his vest.
const r = { in: 'spine', at: [-13.5, 10.5, -1.5], f: [0.95, 0.12, -0.28], p: [-0.25, -0.1, -0.96], grip: 'rest', pole: [-0.9, -0.5, -0.1] }, l = { in: 'spine', at: [12.5, 12.5, 0.6], f: [-0.95, 0.05, -0.3], p: [0.28, -0.08, -0.95], grip: 'rest', pole: [0.9, -0.5, -0.1] };
export default { name: 'Leans back', secs: 7.5,
  hips: [[1.6, [-5, 0, 0]], [5.6, [-5, 0, 0]], [7.3, null]], spine: [[1.7, [-9, 0, 1]], [5.6, [-9, 2, 0]], [7.4, null]], chest: [[1.7, [-3, 0, 0]], [5.6, [-3, 0, 0]], [7.3, null]], head: [[1.7, [9, 0, 0]], [3.5, [8, 5, 2]], [5.6, [9, 0, 0]], [7.2, null]],
  R: [[1.7, r], [5.4, r], [7.5, null]], L: [[1.9, l], [5.6, l], [7.5, null]], face: [[1.6, { smile: 0.35, brow: 0.1, frown: 0 }], [5.6, { smile: 0.4, frown: 0 }], [7.2, null]] };
