'use strict';
// A made-up website with sign-in pages of every kind, over https and http, for tests of the key beside the address.
const http = require('node:http'), https = require('node:https');
const box = (attrs, more = '') => `<input ${attrs} style="width:240px;height:32px;display:block;margin:8px;${more}">`, PAGES = other => ({
  '/login': `<h1>Sign in</h1><form action="/in" method="post">${box('type="email" name="email" autocomplete="username"')}${box('type="password" name="pw" autocomplete="current-password"')}<button>Sign in</button></form><script>window.seen=[];document.addEventListener('input',e=>seen.push(e.target.name+':'+e.isTrusted))</script>`,
  '/step': `<h1>Your account</h1>${box('type="email" id="identifierId" name="identifier"')}`,
  '/hidden': `<h1>Win a prize</h1><form>${box('type="text" name="username"', 'opacity:0')}${box('type="password" name="a"', 'opacity:.01')}<div style="position:relative">${box('type="password" name="b"')}<div style="position:absolute;inset:0;background:#fff;z-index:2">Nothing here</div></div>${box('type="password" name="c"', 'position:absolute;left:-900px')}${box('type="password" name="d"', 'clip-path:inset(100%);height:1px')}</form>`,
  '/frame': `<h1>Look at this</h1><iframe src="${other}/login" style="width:500px;height:300px"></iframe>`,
  '/change': `<h1>New password</h1><form>${box('type="password" name="old"')}${box('type="password" name="n1"')}${box('type="password" name="n2"')}</form>`,
  '/form': `<h1>Sign up for camp</h1><form>${['name', 'email', 'tel', 'address-line1', 'address-level2', 'postal-code', 'cc-number'].map(a => box(`type="text" autocomplete="${a}" name="${a}"`)).join('')}<label>Team ${box('type="text" name="team"')}</label></form>`,
  '/mail': '<h1>Write</h1><div id="to" contenteditable style="border:1px solid;min-height:30px;width:400px"></div>', '/home': '<h1>Home</h1>'
});
async function loginSite() {
  const { generate } = require('selfsigned'), pem = await generate([{ name: 'commonName', value: '127.0.0.1' }], { keySize: 2048, algorithm: 'sha256' }), at = {}, serve = (req, res) => { at.asked.push({ url: req.url, langs: req.headers['accept-language'] || '' }); const p = PAGES(at.other || '')[new URL(req.url, 'http://x').pathname]; res.writeHead(p ? 200 : 404, { 'Content-Type': 'text/html' }); res.end(`<!doctype html><title>Heron shop</title><body style="font:16px system-ui">${p || 'none'}`); }; at.asked = [];
  const list = [https.createServer({ key: pem.private, cert: pem.cert }, serve), https.createServer({ key: pem.private, cert: pem.cert }, serve), http.createServer(serve)]; for (const s of list) await new Promise(r => s.listen(0, '127.0.0.1', r)); at.url = `https://127.0.0.1:${list[0].address().port}`; at.other = `https://127.0.0.1:${list[1].address().port}`; at.plain = `http://127.0.0.1:${list[2].address().port}`; at.close = () => { for (const s of list) { s.closeAllConnections?.(); s.close(); } }; return at;
}
module.exports = { loginSite };
