'use strict';
// The models Golem offers for offline mode, tried with Golem's own chat on a Windows PC with 16 GB of memory and no graphics card (December 2026).
// size: the download, in bytes. role: fast answers everything, deep takes the bigger jobs while there is memory for it. sees: it can look at pictures.
const MODELS = [
  { id: 'qwen3.5:4b', name: 'Qwen3.5 4B', role: 'fast', size: 3.4e9, sees: true, about: '' },
  { id: 'qwen3.5:9b', name: 'Qwen3.5 9B', role: 'deep', size: 6.6e9, sees: true, about: '' }
];
module.exports = { MODELS };
