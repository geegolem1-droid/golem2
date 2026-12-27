// QR codes on the screen. The pictures in test/e2e/qr.json were made with the "qrcode" package.
const codes = require('../qr.json');
module.exports = async ({ google, native, P, js, senses, page, mouse, away, mode, text, sleep, until, need, step, shot, mid }) => {
  const draw = (name, size) => { const { rows } = codes[name], n = rows.length; return `<canvas id=${name} width=${(n + 8) * size} height=${(n + 8) * size} style="margin:10px"></canvas><script>{const g=document.getElementById('${name}').getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,9999,9999);g.fillStyle='#000';${JSON.stringify(rows)}.forEach((r,y)=>[...r].forEach((c,x)=>c==='1'&&g.fillRect((x+4)*${size},(y+4)*${size},${size},${size})))}</script>`; };
  await step('Reads the QR codes on the screen without any AI, and offers the link', async () => {
    const w = await page('Poster', draw('link', 5) + draw('wifi', 4), { x: 500, y: 240, w: 640, h: 460 });
    const asked = google.asked.length;
    await P("anansi.call('ask', 'scan this QR code')");
    await until('the answer', async () => /example\.com\/tournament/.test(await text()), 9000);
    need(google.asked.length === asked, 'It asked Google');
    mouse(mid, 0); await until('the big view', async () => (await mode()) === 'big'); await sleep(700); await shot('qr', `760x700+${mid - 330}+0`);
    need(/example\.com/.test(await P("$('sources').innerText")), 'no link to press');
    await away(); w.destroy();
    return (await text()).replace(/\s+/g, ' ');
  });
  await step('A link from a code opens only when the person asks for that', async () => {
    const w = await page('Poster', draw('link', 5), { x: 500, y: 240 });
    let n = 0; google.onStep = () => [[{ functionCall: { name: 'scan_qr', args: {} } }], [{ functionCall: { name: 'open_url', args: { url: 'https://example.com/tournament?id=42' } } }], [{ text: 'Okay.' }]][n++] || [{ text: 'Okay.' }];
    await P("anansi.call('ask', 'what does the code on the poster say, please tell me')");
    await until('the question', () => P("!$('approval').hidden"), 9000);
    need(/QR code/.test(await P("$('ap-reason').textContent")), await P("$('ap-reason').textContent"));
    await P("$('deny').click()"); await sleep(400); w.destroy();
  });
  await step('Reads a code that is held up to the camera', async () => {
    await P("anansi.call('stop')"); // An earlier stop must not end a later scan.
    await js(senses, `{ const g = fakeView.getContext('2d'); const show = () => { g.fillStyle = '#777'; g.fillRect(0, 0, 640, 480); g.fillStyle = '#fff'; g.fillRect(180, 80, 330, 330); g.fillStyle = '#000'; ${JSON.stringify(codes.wifi.rows)}.forEach((r, y) => [...r].forEach((c, x) => c === '1' && g.fillRect(210 + x * 9, 110 + y * 9, 9, 9))); }; show(); window.shown = setInterval(show, 60); } 1`);
    let n = 0; google.onStep = () => (n++ ? [{ text: 'It is the Wi-Fi of Team Room.' }] : [{ functionCall: { name: 'scan_qr', args: { camera: true } } }]);
    const before = google.asked.length;
    await P("anansi.call('ask', 'read the code on my phone, I am holding it up to the camera')");
    await until('the result', () => google.asked.length >= before + 2, 16000);
    const r = google.asked.at(-1).q.contents.at(-1).parts.find((p) => p.functionResponse).functionResponse.response;
    await js(senses, 'clearInterval(shown); 1');
    need(/in front of the camera: WIFI:T:WPA;S:Team Room/.test(r.result || ''), JSON.stringify(r).slice(0, 200));
  });
  await step('Says so when there is no code', async () => {
    await P("anansi.call('ask', '/scan_qr')");
    await until('the answer', async () => /no readable QR code/.test(await text()), 9000);
  });
};
