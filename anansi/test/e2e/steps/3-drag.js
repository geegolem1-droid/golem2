// Click and drag, with a real mouse on a virtual screen.
const FILES = (names, extra = '') => `<div style="padding:60px 10px 10px">${names.map((n) => `<div data-type=ListItem draggable=true data-name="${n}" style="width:420px;height:26px;margin:2px;background:#fff" ondragstart="event.dataTransfer.setData('text/plain', this.dataset.name); event.dataTransfer.effectAllowed='all'">${n}</div>`).join('')}</div>${extra}
<script>window.got = []; document.body.style.minHeight = '100vh'; ondragover = (e) => { e.preventDefault(); window.overs = (window.overs || 0) + 1; }; ondrop = (e) => { e.preventDefault(); const n = e.dataTransfer.getData('text/plain'), t = e.target.closest('[data-type]'); got.push({ n, on: t ? t.dataset.name || t.textContent : '', ctrl: e.ctrlKey, x: e.clientX, y: e.clientY }); if (!t) { const d = document.createElement('div'); d.dataset.type = 'ListItem'; d.dataset.name = n; d.textContent = n; d.style = 'width:420px;height:26px;margin:2px;background:#fff'; document.querySelector('div').append(d); } };</script>`;
module.exports = async ({ google, native, state, P, js, page, step, need, until, sleep, shot, mouse }) => {
  const did = async (args, text = 'drag it') => {
    let n = 0; google.onStep = () => (n++ ? [{ text: 'Finished.' }] : [{ functionCall: { name: 'drag', args } }]);
    const before = google.asked.length;
    await P(`anansi.call('ask', ${JSON.stringify(text)})`);
    await until('the drag', () => google.asked.length >= before + 2, 15000);
    const r = google.asked.at(-1).q.contents.at(-1).parts.find((p) => p.functionResponse).functionResponse.response;
    await until('the end', async () => (await P('state.status')) !== 'working' && (await P('state.status')) !== 'thinking');
    return r.error ? `ERROR ${r.error}` : r.result;
  };
  await step('Drags a file by its name from one folder window into another, and checks that it is there', async () => {
    const a = await page('Downloads', FILES(['notes', 'essay', 'photo']), { x: 60, y: 120, w: 480 }), b = await page('Homework', FILES(['math']), { x: 700, y: 120, w: 480 });
    mouse(400, 700);
    const r = await did({ from: 'essay.docx', from_window: 'Downloads', to_window: 'Homework' }, 'drag my essay from Downloads to Homework');
    const got = await js(b, 'got');
    need(got.length === 1 && got[0].n === 'essay' && got[0].on === '', JSON.stringify(got));
    need(/It is there now/.test(r), r.split('\n')[0]);
    const c = native.cursor(); need(Math.abs(c.x - 400) < 3 && Math.abs(c.y - 700) < 3, `the person's mouse is at ${c.x},${c.y}`);
    a.destroy(); b.destroy();
    return r.split('\n')[0];
  });
  await step('Brings a covered window up in the middle of the drag, and drops on a folder in it', async () => {
    const b = await page('Homework', FILES(['math', 'Science folder']), { x: 260, y: 200, w: 480 }), a = await page('Downloads', FILES(['notes', 'lab report']), { x: 200, y: 160, w: 520, h: 420 });
    state.log.length = 0;
    until('the drop', () => js(b, 'got.length'), 12000).then(() => js(a, "document.querySelector('[data-name=\"lab report\"]').remove()"), () => {}); // What File Explorer does to a file that moved.
    const r = await did({ from: 'lab report', from_window: 'Downloads', to: 'Science folder', to_window: 'Homework' });
    const got = await js(b, 'got');
    need(got.length === 1 && got[0].on === 'Science folder', `${JSON.stringify(got)} ${r.split('\n')[0]}`);
    need(/gone from the old place/.test(r), r.split('\n')[0]);
    const order = state.log.map((l) => l[0]), lift = order.indexOf('lift');
    need(lift > order.indexOf('down') && lift < order.lastIndexOf('up'), order.join());
    a.destroy(); b.destroy();
  });
  await step('Does not say a file went into a folder when it is still in the old place', async () => {
    const a = await page('Downloads', FILES(['notes', 'Homework box']), { x: 60, y: 120, w: 480 });
    const r = await did({ from: 'notes', to: 'Homework box' });
    need(/still in the old place/.test(r), r.split('\n')[0]);
    a.destroy();
  });
  await step('Copies when asked, with Ctrl held only for the drop', async () => {
    const a = await page('Downloads', FILES(['notes']), { x: 60, y: 120, w: 480 }), b = await page('Homework', FILES(['math']), { x: 700, y: 120, w: 480 });
    state.log.length = 0;
    await did({ from: 'notes', from_window: 'Downloads', to_window: 'Homework', as: 'copy' });
    const order = state.log.map((l) => l[0]);
    need(order.indexOf('keydown') > order.indexOf('down') && order.indexOf('keyup') > order.lastIndexOf('up'), order.join());
    need((await js(b, 'got.length')) === 1, 'not dropped');
    a.destroy(); b.destroy();
  });
  await step('Drags several files together', async () => {
    const a = await page('Downloads', FILES(['one', 'two', 'three']), { x: 60, y: 120, w: 480 }), b = await page('Homework', FILES(['math']), { x: 700, y: 120, w: 480 });
    state.log.length = 0;
    await did({ from: 'one', also: ['three'], from_window: 'Downloads', to_window: 'Homework' });
    const order = state.log.map((l) => l[0]).filter((l) => l !== 'to');
    need(order.slice(0, 3).join() === 'tap,tapWith,down', order.join());
    a.destroy(); b.destroy();
  });
  await step('Moves a slider and selects text by position', async () => {
    const a = await page('Player', `<input id=s type=range min=0 max=100 value=0 style="position:absolute;left:50px;top:100px;width:400px;margin:0"><p id=t style="position:absolute;left:50px;top:180px;margin:0;font:20px monospace">Select these words please</p>`, { x: 100, y: 100 });
    const at = (x, y) => [Math.round((100 + x) / 1366 * 1000), Math.round((100 + y) / 768 * 1000)];
    let [x1, y1] = at(58, 108), [x2, y2] = at(330, 108);
    await did({ x1, y1, x2, y2 });
    const v = Number(await js(a, "document.getElementById('s').value"));
    need(v > 60 && v < 80, `slider at ${v}`);
    [x1, y1] = at(51, 192); [x2, y2] = at(203, 192);
    await did({ x1, y1, x2, y2 });
    const s = await js(a, 'String(getSelection())');
    need(/Select these/.test(s), `selected "${s}"`);
    a.destroy();
    return `slider at ${v}, selected "${s}"`;
  });
  await step('Drops nothing when it is stopped on the way', async () => {
    const a = await page('Downloads', FILES(['notes']), { x: 60, y: 120, w: 480 }), b = await page('Homework', FILES(['math']), { x: 700, y: 120, w: 480 });
    state.log.length = 0;
    google.onStep = () => [{ functionCall: { name: 'drag', args: { from: 'notes', from_window: 'Downloads', to_window: 'Homework' } } }];
    await P("anansi.call('ask', 'drag notes to homework')");
    await until('the press', () => state.log.some((l) => l[0] === 'down'), 9000);
    await P("anansi.call('stop')");
    await until('the button up', () => state.log.some((l) => l[0] === 'up'));
    await sleep(400);
    need(state.log.some((l) => l[0] === 'escape'), 'no Escape');
    need((await js(b, 'got.length')) === 0, 'It dropped the file');
    a.destroy(); b.destroy();
  });
  await step('Asks before a file goes to a website that nobody mentioned', async () => {
    const a = await page('Downloads', FILES(['diary']), { x: 60, y: 120, w: 480 }), b = await page('Share site', FILES([]), { x: 700, y: 120, w: 480, process: 'chrome' });
    google.onStep = () => [{ functionCall: { name: 'drag', args: { from: 'diary', from_window: 'Downloads', to_window: 'Share site' } } }];
    await P("anansi.call('ask', 'what is on this page')");
    await until('the question', () => P("!$('approval').hidden"), 9000);
    const why = await P("$('ap-reason').textContent");
    await P("$('deny').click()"); await sleep(500);
    need(/gives a file to a website/.test(why), why);
    need((await js(b, 'got.length')) === 0, 'It dropped the file');
    a.destroy(); b.destroy();
  });
};
