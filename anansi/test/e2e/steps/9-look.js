// Pictures of the glass over a busy background, for a person to look at.
const PAINT = `(c) => { const g = c.getContext('2d'), W = c.width, H = c.height; const s = g.createLinearGradient(0, 0, W, H); s.addColorStop(0, '#0d5c9e'); s.addColorStop(.35, '#e8894a'); s.addColorStop(.6, '#7b2f8f'); s.addColorStop(1, '#0c8f6b'); g.fillStyle = s; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) { g.fillStyle = ['#fff8', '#0006', '#fd08', '#0ff6'][i % 4]; g.beginPath(); g.arc((i * 197) % W, (i * 83) % 420, 8 + (i * 7) % 30, 0, 7); g.fill(); }
  g.fillStyle = '#fff'; g.fillRect(W * .52, 0, W * .3, 230); g.fillStyle = '#111'; g.font = '15px sans-serif'; for (let i = 0; i < 14; i++) g.fillText('The quick brown fox jumps over the lazy dog 1234567890', W * .52 + 12, 18 + i * 17); }`;
module.exports = async ({ BrowserWindow, panel, P, js, mouse, mode, state, speech, silence, google, until, asleep, step, shot, sleep, mid, W }) => {
  await step('Look: the glass over a busy background', async () => {
    const wall = new BrowserWindow({ x: 0, y: 0, width: W, height: 700, frame: false, title: 'wall' });
    await wall.loadURL('data:text/html,<body style="margin:0"><canvas id=c></canvas>');
    await js(wall, `const c = document.getElementById('c'); c.width = ${W}; c.height = 700; (${PAINT})(c)`);
    wall.moveTop(); panel.moveTop();
    await P(`{ const c = document.createElement('canvas'); c.width = ${W}; c.height = 700; (${PAINT})(c); c.videoWidth = ${W}; glass.rest = () => {}; glass.watch = () => {}; glass.video = c; glass.stream = { getTracks: () => [] }; glass.place = () => ({ win: { x: screenX, y: screenY }, screen: { x: 0, y: 0, width: ${W} } }); glass.draw(); }`);
    await sleep(500);
    const area = `760x330+${mid - 330}+0`;
    await shot('look-1-asleep', area);
    await speech(10); await silence(5); state.hearName(0.95);
    await until('the island', async () => (await mode()) === 'hears');
    const talk = speech(30, 0.12); await sleep(420); await shot('look-2-hears', area); await talk;
    google.live.heard('Anansi, what is the tallest mountain in Washington?');
    google.live.speak('Mount Rainier. It is 14,410 feet high.', 1200);
    await until('speaking', async () => (await mode()) === 'speaks'); await sleep(300); await shot('look-3-speaks', area);
    google.live.done();
    mouse(mid, 0); await until('big', async () => (await mode()) === 'big'); await sleep(2200); await shot('look-4-big', area);
    mouse(300, 600); await until('closed', async () => (await mode()) !== 'big'); await sleep(500);
    await P("island = 'asks'; shape()"); await sleep(900); await shot('look-5-asks', area);
    await P("island = 'works'; shape()"); await sleep(900); await shot('look-6-works', area);
    await P("island = ''; shape()");
    wall.destroy();
    await asleep();
  });
};
