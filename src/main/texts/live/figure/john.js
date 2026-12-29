// High John: how he sits, where his things are, and how he is lit. His actions are in acts/, one file each. To add one, write the file and name it here.
import scarf from '/live/figure/acts/scarf.js';
import hat from '/live/figure/acts/hat.js';
import back from '/live/figure/acts/back.js';
import note from '/live/figure/acts/note.js';
import coffee from '/live/figure/acts/coffee.js';
import watch from '/live/figure/acts/watch.js';
import beard from '/live/figure/acts/beard.js';
import steeple from '/live/figure/acts/steeple.js';
import papers from '/live/figure/acts/papers.js';
import drum from '/live/figure/acts/drum.js';
import window from '/live/figure/acts/window.js';
import cuffs from '/live/figure/acts/cuffs.js';
import chin from '/live/figure/acts/chin.js';
import laptop from '/live/figure/acts/laptop.js';
import laugh from '/live/figure/acts/laugh.js';
export default {
  name: 'High John', plate: 'HIGH JOHN', model: '/live/figure/john.txt',
  home: {
    spine: [3, 0, 0], chest: [2, 0, 0], head: [-3, 3, 0], face: { smile: 0.22, brow: 0.05, frown: 0.12, jaw: 0, wide: 0, round: 0, lid: 0 },
    R: { at: [-14.5, 2.4, 3.5], f: [0.80, -0.06, 0.60], p: [0, -1, 0.02], grip: 'rest', pole: [-0.8, -0.35, -0.45] }, L: { at: [12.5, 4.6, 5.5], f: [-0.90, -0.12, 0.42], p: [0.05, -1, -0.05], grip: 'rest', pole: [0.8, -0.35, -0.45] },
    talk: { R: { f: [0.18, 0.42, 0.88], p: [0.72, 0.62, 0.05] }, L: { f: [-0.18, 0.42, 0.88], p: [-0.72, 0.62, 0.05] } },
    things: { mug: { at: [-30, 0, 9], deg: [0, -50, 0] }, pen: { at: [-18, 0.95, 20], deg: [0, 70, 0] }, watch: { in: 'chest', at: [7.6, 9.5, -12], deg: [70, 0, 0] }, cover: { in: 'watch', at: [0, 0.32, -2.6], deg: [0, 0, 0] }, page: { at: [-5, 0.36, 14], deg: [0, 7, 0] } }
  },
  // near: a little closer, for when he is small.
  near: { at: [0.5, 36.6, 0], fov: 38.5 }, view: { eye: [11, 60, 124], at: [0.5, 33, 0], fov: 41, lips: [2.75, 50.57, -1.35] }, acts: [scarf, hat, back, note, coffee, watch, beard, steeple, papers, drum, window, cuffs, chin, laptop, laugh]
};
