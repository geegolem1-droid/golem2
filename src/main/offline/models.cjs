'use strict';
// The models Golem offers for offline mode, tried with Golem's own chat on a Windows PC with 16 GB of memory and no graphics card (December 2026).
// size: the download, in bytes. role: fast answers everything, deep takes the bigger jobs while there is memory for it. sees: it can look at pictures.
const MODELS = [
  { id: 'lfm3:1.7b', name: 'LFM3 1.7B', role: 'fast', size: 1099638680, sees: false, terms: 'By Liquid AI. Free for personal use.', page: 'https://ollama.com/library/lfm3',
    about: 'Small and quick, for every day. In the test it got 124 of 132 jobs with your tasks, school and notes right, most of them in 5 to 12 seconds. It cannot look at pictures, and it slips on tricky questions.' },
  { id: 'qwen3.5:4b', name: 'Qwen3.5 4B', role: 'deep', size: 3324173934, sees: true, terms: 'By Alibaba. Free, open licence.', page: 'https://ollama.com/library/qwen3.5',
    about: 'Thinks better and can look at pictures, but slower. In the test it got 79 of 88 of the same jobs right, in 33 to 47 seconds each, and 7 of 9 hard questions. Golem uses it for algebra, languages, writing, projects and creations while there is memory for it.' }
];
module.exports = { MODELS };
