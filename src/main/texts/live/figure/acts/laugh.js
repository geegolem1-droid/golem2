// Something amuses him: a quiet laugh.
const shake = T => 0.35 + Math.max(0, Math.sin(T * 13)) * 1.1, jaw = T => ({ smile: 1, brow: 0.5, frown: 0, lid: 0.32, jaw: 0.22 + Math.max(0, Math.sin(T * 13)) * 0.16 });
export default { name: 'Laughs quietly', secs: 3.8, quiet: true,
  shrug: [[0.6, shake], [2.4, shake], [3.4, null]], head: [[0.7, [-6, 4, 4]], [1.6, [-7, 0, 5]], [2.4, [3, -2, 2]], [3.6, null]], spine: [[0.7, [-3, 0, 0]], [2.4, [2, 0, 0]], [3.6, null]], face: [[0.6, jaw], [2.3, jaw], [2.9, { smile: 0.8, brow: 0.3, frown: 0 }], [3.8, null]] };
