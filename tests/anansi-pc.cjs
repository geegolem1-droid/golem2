'use strict';
// GOLEM_TEST_ANANSI points here: a pretend PC with an Anansi, inside Golem's own process. ANANSI_PC says what is on it, see anansi-world.cjs.
const { world } = require('./anansi-world.cjs'), w = globalThis.anansiPC = world(JSON.parse(process.env.ANANSI_PC || '{}'));
module.exports = { roaming: w.roaming, local: w.dir, list: w.list, pack: w.pack, tools: w.tools, options: { start: 1500, tries: 2, ...(process.env.ANANSI_ONLINE ? { fetcher: async () => new Response(w.zip) } : {}) }, begin: { first: +process.env.ANANSI_FIRST || 600, every: 100 } };
