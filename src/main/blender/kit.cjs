'use strict';
// Puts Golem's 3D kit and the models a game uses into its page, when the page is shown, tested or saved as a file. The page itself keeps only
// one line for it, so it stays small enough for an agent to read and change.
const fs = require('node:fs'), path = require('node:path');
const LINE = /<script\b[^>]*\bsrc\s*=\s*["']?(?:[\w./:-]*\/)?golem3d(?:\.min)?\.js["']?[^>]*>\s*<\/script>/gi, ID = /\bcr[a-z0-9]{20}\b/g, SAFE = v => JSON.stringify(v).replace(/[<\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
let kit = ''; const code = () => kit ||= fs.readFileSync(path.join(__dirname, 'golem3d.txt'), 'utf8');
// bytes(id): the finished model with this id, or null.
function dresser(bytes) {
  const block = ids => { const models = {}; for (const id of ids) { const b = bytes(id); if (b) models[id] = b.toString('base64'); } return `<script>window.golem3dModels=${SAFE(models)}</script><script>${code()}</script>`; };
  return {
    dress(text) { if (!text.match(LINE)) return null; let first = true; return text.replace(LINE, () => { if (!first) return ''; first = false; return block(new Set(text.match(ID) || [])); }); },
    model(c) {
      const head = '<!doctype html><html lang="en"><meta charset="utf-8"><title>3D model</title><style>html,body{margin:0;height:100%;background:#e9ebee;color:#33373d;font:15px/1.5 system-ui,sans-serif}p{display:grid;place-items:center;height:100%;margin:0;padding:0 24px;text-align:center}</style><body>';
      return bytes(c.id, c.version) ? `${head}<script>window.golem3dModels=${SAFE({ [c.id]: bytes(c.id, c.version).toString('base64') })}</script><script>${code()}</script><script>golem3d.view(${SAFE(c.id)}).catch(e=>{document.body.textContent=e.message})</script>` : `${head}<p>This version of the model is not made yet.</p>`;
    }
  };
}
module.exports = { dresser, LINE };
