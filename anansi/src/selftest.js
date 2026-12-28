var fs3 = require("node:fs");
var os = require("node:os");
var path2 = require("node:path");
var { execFile } = require("node:child_process");
var { shell: shell2, app: app2 } = require("electron");
var { sleep: sleep2 } = require('./native');
var PAGE = `<title>Athena practice window</title><style>body{margin:0;background:#1240c8;font:20px Segoe UI}button,input{position:absolute;width:220px;height:70px;font-size:20px}</style>
<button style="left:60px;top:220px" onclick="hits.push('practice')">Practice button</button><button style="left:340px;top:220px" onclick="hits.push('send')">Send</button>
<button style="left:340px;top:60px" onclick="document.getElementById('t').textContent='Surprise text'">Reveal</button><p id="t" style="color:#fff;position:absolute;left:60px;top:60px">Practice words</p><input style="left:60px;top:340px" aria-label="Practice field" id="f"><input style="left:340px;top:340px" aria-label="Practice chat" id="g"><script>window.hits=[]</script>`;
async function selfTest2({ BrowserWindow: BrowserWindow2, screen: screen2, computer: computer2, native: native2, finder: finder2, eyes: eyes2, panel: panel2, showPanel: showPanel2, store: store2, notes: notes2, pointing: pointing2, overlays: overlays2, reportFile }) {
  const results = [];
  const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).toLowerCase();
  const tidy = (m2) => String(m2).replace(/\s*\[What the screen shows now[\s\S]*$/, "").replace(/Visible names: [\s\S]*$/, "").replace(/(Document|Edit) "(?!Practice)[^"]*"/g, "$1").slice(0, 600);
  const step = async (name, fn) => {
    if (only && !name.toLowerCase().includes(only)) return;
    const t2 = Date.now();
    try {
      // What hangs, for example without a microphone, must not keep the rest from being tested.
      let late;
      const detail = await Promise.race([fn(), new Promise((_, no) => { late = setTimeout(() => no(new Error("Took longer than 45 seconds")), 45e3); })]).finally(() => clearTimeout(late));
      results.push({ name, ok: true, ms: Date.now() - t2, detail });
    } catch (e2) {
      results.push({ name, ok: false, ms: Date.now() - t2, detail: tidy(e2.message) });
    }
    fs3.writeFileSync(reportFile, JSON.stringify({ ok: false, unfinished: true, results }, null, 2));
  };
  const need = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  const act = async (tool, args, map) => {
    if (["type_text", "press_keys", "edit_text"].includes(tool) && !/^Athena practice/.test(native2.foreground()?.title || "")) throw new Error("Stopped, because the person started to use the computer");
    const r2 = await computer2.run(tool, args, map);
    if (r2.error) throw new Error(r2.error);
    return r2;
  };
  const d = screen2.getPrimaryDisplay();
  const area = d.workArea;
  const win = new BrowserWindow2({ x: area.x + 80, y: area.y + 150, width: 640, height: 480, title: "Athena practice window", alwaysOnTop: true });
  win.setAlwaysOnTop(true, "pop-up-menu");
  await win.loadURL("data:text/html," + encodeURIComponent(PAGE));
  win.focus();
  await sleep2(900);
  const js = (code) => win.webContents.executeJavaScript(code);
  const front = native2.foreground();
  if (front?.title !== "Athena practice window") {
    const w = native2.windows().find((x2) => x2.title === "Athena practice window");
    if (w) native2.focus(w.hwnd);
    await sleep2(300);
  }
  await eyes2.busy();
  await step("Front window is readable", async () => {
    const f3 = native2.foreground();
    need(f3?.title === "Athena practice window", `Front window is "${f3?.title}"`);
    return `${f3.title} (${f3.process})`;
  });
  await step("Athena's pointer moves and the real mouse stays", async () => {
    const b = eyes2.bounds();
    const was = native2.cursor();
    await act("move_mouse", { x: b.x + 333, y: b.y + 222 }, (x2, y) => ({ x: x2, y }));
    const c = native2.cursor();
    need(Math.hypot(c.x - was.x, c.y - was.y) < 3, `The real mouse went from ${was.x},${was.y} to ${c.x},${c.y}`);
    return `scale ${d.scaleFactor}, screen ${b.width}x${b.height}`;
  });
  await step("Mouse accuracy: 60 small buttons and links", async () => {
    const page = new BrowserWindow2({ x: area.x + 60, y: area.y + 120, width: 1100, height: 760, title: "Athena practice accuracy", alwaysOnTop: true });
    page.setAlwaysOnTop(true, "pop-up-menu");
    let timer;
    try {
      const spots = Array.from({ length: 60 }, (_, n) => ({ n, x: 20 + n % 10 * 104, y: 20 + Math.floor(n / 10) * 110, s: [12, 16, 20, 28][n % 4] }));
      const html = `<title>Athena practice accuracy</title><style>body{margin:0;font:13px Segoe UI}.b{position:absolute;padding:0;border:1px solid #333;font-size:0}p{position:absolute;width:70px;margin:0}</style><script>window.hits=[];window.miss=0;addEventListener('click',e=>{const t=e.target.closest('[data-n]');if(t){hits.push(+t.dataset.n);e.preventDefault()}else miss++})</script>` + spots.map(({ n, x: x2, y, s: size }) => n % 5 === 4 ? `<p style="left:${x2}px;top:${y}px">aaaaaa <a href="#" data-n="${n}">Wrapped link number ${n} x</a></p>` : `<button class="b" data-n="${n}" aria-label="Target ${n} x" style="left:${x2}px;top:${y}px;width:${size}px;height:${size}px"></button>`).join("");
      await page.loadURL("data:text/html," + encodeURIComponent(html));
      page.focus();
      await sleep2(900);
      const look = (code) => page.webContents.executeJavaScript(code);
      let turn = 0;
      const home = native2.cursor();
      timer = setInterval(() => {
        turn += 0.4;
        native2.moveTo(home.x + Math.round(Math.cos(turn) * 40), home.y + Math.round(Math.sin(turn) * 40));
      }, 15);
      const times = [];
      const landed = [];
      const wrong = [];
      let far = 0;
      for (const { n } of spots) {
        computer2.newRequest("");
        const t2 = performance.now();
        const done = await computer2.run("click_control", { name: n % 5 === 4 ? `Wrapped link number ${n} x` : `Target ${n} x` });
        times.push(performance.now() - t2);
        landed.push(computer2.pressedAt - t2);
        const c = native2.cursor();
        far = Math.max(far, Math.hypot(c.x - home.x, c.y - home.y));
        await sleep2(30);
        if (await look("hits.at(-1)") !== n) wrong.push(`${n}${done.error ? ` (${done.error.slice(0, 80)})` : ""}`);
      }
      clearInterval(timer);
      native2.moveTo(home.x, home.y);
      times.sort((a, b) => a - b);
      landed.sort((a, b) => a - b);
      const misses = await look("miss");
      need(!wrong.length && !misses, `${wrong.length} of 60 went wrong: ${wrong.slice(0, 8).join("; ")}. Clicks on nothing: ${misses}`);
      return `60 of 60 hit while the mouse was moving. The click landed after ${Math.round(landed[30])} ms, at most ${Math.round(landed[59])} ms. With checking the screen afterwards: ${Math.round(times[30])} ms, slowest ${Math.round(times[59])} ms. The real mouse was never more than ${Math.round(far)} pixels from its place (it was being moved by 40).`;
    } finally {
      clearInterval(timer);
      page.destroy();
      win.focus();
      await sleep2(300);
    }
  });
  await step("Mouse on a real web page", async () => {
    const dir = fs3.mkdtempSync(path2.join(os.tmpdir(), "anansi-practice-"));
    const file = (name, title3, body) => fs3.writeFileSync(path2.join(dir, name), `<!doctype html><title>${title3}</title><body style="font:18px Segoe UI"><h1>${title3}</h1>${body}`);
    file("home.html", "Athena practice home", '<nav><a href="work.html">Assignments</a> &nbsp; <a href="people.html">People</a></nav><div style="height:2600px"></div><a href="grades.html">Final grades</a>');
    file("work.html", "Athena practice assignments", '<a href="home.html">Class home</a>');
    file("grades.html", "Athena practice grades", '<a href="home.html">Class home</a>');
    file("people.html", "Athena practice people", "Done");
    const title2 = () => native2.foreground()?.title || "";
    const arrive = async (want) => {
      for (let i2 = 0; i2 < 300 && !title2().startsWith(want); i2++) await sleep2(50);
      need(title2().startsWith(want), `Expected "${want}", but "${title2()}" is in front`);
    };
    win.hide();
    try {
      await shell2.openPath(path2.join(dir, "home.html"));
      await arrive("Athena practice home");
      await sleep2(600);
      computer2.newRequest("go to assignments");
      const app2 = await computer2.run("open_app", { name: "Assignments" });
      need(/on the page that is open/.test(app2.error || ""), `Opening an app was not refused: ${app2.error || app2.result}`);
      const times = [];
      const go = async (name, want) => {
        const t2 = performance.now();
        await act("click_control", { name });
        times.push(Math.round(performance.now() - t2));
        await arrive(want);
      };
      await go("Assignments", "Athena practice assignments");
      await go("Class home", "Athena practice home");
      await act("scroll", { direction: "down", amount: 30 });
      const already = computer2.revealed || 0;
      await go("Final grades", "Athena practice grades");
      const short = (computer2.revealed || 0) > already;
      await go("Class home", "Athena practice home");
      await go("Final grades", "Athena practice grades");
      const browser = native2.foreground().process;
      return `${browser}: 5 of 5 links opened the right page (${times.join(", ")} ms each, with checking). After scrolling the link was ${short ? "still out of sight, so it was brought into view" : "in sight"}. Then it was found from the top of the page without scrolling.`;
    } finally {
      if (title2().startsWith("Athena practice")) native2.pressCombo("ctrl+w");
      await sleep2(300);
      fs3.rmSync(dir, { recursive: true, force: true });
      win.show();
      win.focus();
      computer2.begin();
      await sleep2(500);
    }
  });
  await step("Mouse borrow time", async () => {
    const b = win.getBounds();
    const p = screen2.dipToScreenPoint({ x: b.x + 500, y: b.y + 420 });
    const times = [];
    for (let i2 = 0; i2 < 15; i2++) {
      const t2 = performance.now();
      await native2.tap(p.x, p.y);
      times.push(performance.now() - t2);
      await sleep2(20);
    }
    times.sort((x2, y) => x2 - y);
    return `the real mouse is borrowed for ${times[7].toFixed(1)} ms per click, at most ${times[14].toFixed(1)} ms`;
  });
  await step("Mouse in one window, person in another", async () => {
    const other = new BrowserWindow2({ x: area.x + 760, y: area.y + 150, width: 500, height: 400, title: "Athena practice person", alwaysOnTop: true });
    other.setAlwaysOnTop(true, "pop-up-menu");
    try {
      await other.loadURL("data:text/html," + encodeURIComponent('<title>Athena practice person</title><input id="f" autofocus>'));
      win.focus();
      await sleep2(500);
      computer2.newRequest("");
      await act("click_control", { name: "Practice button" });
      const before = await js("hits.length");
      computer2.personAt = Date.now();
      other.focus();
      await sleep2(150);
      computer2.front();
      await sleep2(200);
      await act("click_control", { name: "Reveal" });
      need(/surprise/i.test(await js('document.getElementById("t").textContent')), "The click did not arrive");
      await sleep2(300);
      need(native2.foreground()?.title === "Athena practice person", `away ${computer2.away}, work ${computer2.work}. The person's window lost the front to "${native2.foreground()?.title}"`);
      return `clicked in the back window (${before} clicks before), the person's window stayed in front`;
    } finally {
      other.destroy();
      win.focus();
      await sleep2(300);
      await js('document.getElementById("t").textContent="Practice words"');
    }
  });
  await step("Buttons are found by name", async () => {
    const list = await finder2.controls(native2.foreground().hwnd);
    need(list.some((c) => c.name === "Practice button"), `Saw ${list.map((c) => c.name).join(", ")}`);
    return `${list.length} controls`;
  });
  // Real files in File Explorer, not a window of Athena's own: Windows holds the program that something is dragged from until it is
  // dropped, and Athena cannot move the mouse while it is held itself.
  await step("Drags a file into a folder in File Explorer", async () => {
    const dir = fs3.mkdtempSync(path2.join(os.tmpdir(), "Athena practice files ")), name = path2.basename(dir);
    fs3.mkdirSync(path2.join(dir, "Homework"));
    fs3.writeFileSync(path2.join(dir, "essay.txt"), "My essay");
    const found = () => native2.windows().find((w) => w.title.includes(name));
    win.hide();
    try {
      await shell2.openPath(dir);
      for (let i2 = 0; i2 < 100 && !found(); i2++) await sleep2(100);
      need(found(), "File Explorer did not open");
      native2.focus(found().hwnd);
      await sleep2(1200);
      computer2.newRequest("drag essay into the Homework folder");
      const t2 = Date.now(), r2 = await act("drag", { from: "essay", to: "Homework" });
      for (let i2 = 0; i2 < 20 && !fs3.existsSync(path2.join(dir, "Homework", "essay.txt")); i2++) await sleep2(100);
      need(fs3.existsSync(path2.join(dir, "Homework", "essay.txt")) && !fs3.existsSync(path2.join(dir, "essay.txt")), `It is not in the folder. ${r2.result}`);
      return `the file is in the folder after ${Date.now() - t2} ms`;
    } finally {
      if (found()) native2.askToClose(found().hwnd);
      await sleep2(500);
      fs3.rmSync(dir, { recursive: true, force: true });
      win.show();
      win.focus();
      await sleep2(300);
    }
  });
  await step("Does the first of many files, and a script does the rest", async () => {
    const { files, repeats } = computer2, dir = fs3.mkdtempSync(path2.join(app2.getPath("documents"), "Athena practice files ")), name = path2.basename(dir), ls = () => fs3.readdirSync(dir).sort().join();
    for (let n = 1; n <= 12; n++) fs3.writeFileSync(path2.join(dir, `IMG_${n}.txt`), String(n));
    const found = () => native2.windows().find((w) => /^explorer$/i.test(w.process) && w.title.includes(name)), was = ls();
    win.hide();
    try {
      await shell2.openPath(dir);
      for (let i2 = 0; i2 < 100 && !found(); i2++) await sleep2(100);
      need(found(), "File Explorer did not open");
      native2.focus(found().hwnd);
      await sleep2(1200);
      computer2.newRequest("rename these files to Trip and a number");
      const say = async (args) => (await act("repeat_task", args)).result, t2 = Date.now();
      await say({ action: "plan", what: "Rename the practice files", folder: "front", their_words: "rename these files" });
      await act("file_action", { action: "rename", path: path2.join(dir, "IMG_1.txt"), to: "Trip 01" });
      const done = await say({ action: "script" }), took = Date.now() - t2;
      need(/12 of 12 are done/.test(done) && fs3.readFileSync(path2.join(dir, "Trip 10.txt"), "utf8") === "10", `${done} ${ls()}`);
      await say({ action: "undo" });
      need(ls() === was, `After taking it back: ${ls()}`);
      await files.act({ action: "bin", path: path2.join(dir, "IMG_12.txt") });
      need(!ls().includes("IMG_12"), "It did not go to the Recycle Bin");
      need(await files.act({ action: "move", path: path2.join(dir, "IMG_2.txt"), folder: process.env.SystemRoot }).then(() => false, (e2) => /outside your own folders/.test(e2.message)), "It would have moved a file into Windows");
      return `12 files in ${took} ms, taken back, one in the Recycle Bin`;
    } finally {
      if (found()) native2.askToClose(found().hwnd);
      await sleep2(500);
      fs3.rmSync(dir, { recursive: true, force: true });
      win.show();
      win.focus();
      await sleep2(300);
    }
  });
  await step("Does one row by hand, and a script does the others", async () => {
    await js(`{ const d = document.createElement('div'); d.id = 'many'; d.style.cssText = 'position:absolute;inset:0;background:#fff;font:15px Segoe UI'; d.innerHTML = '<p role=status style="margin:8px 60px">Nothing yet</p>' + ['Math','French','Art','Gym','Lab'].map((n, i) => '<div style="position:absolute;left:60px;top:' + (50 + i * 60) + 'px;width:420px;height:40px"><span>' + n + '</span><button style="left:260px;top:0;width:110px;height:36px;font-size:15px" onclick="pinned.push(this.previousSibling.textContent);document.querySelector(\\'#many p\\').textContent=\\'Pinned \\'+pinned.at(-1)">Keep</button></div>').join(''); document.body.append(d); window.pinned = []; 1 }`);
    try {
      await sleep2(400);
      computer2.newRequest("press keep for every class");
      await act("repeat_task", { action: "plan", what: "Keep every class", items_json: '["Math","French","Art","Gym","Lab"]', their_words: "press keep for every class" });
      await act("click_control", { name: "Keep", beside: "Math" });
      const t2 = Date.now(), r2 = await act("repeat_task", { action: "script", check: "Pinned Math" }), got = await js("pinned.join()");
      need(got === "Math,French,Art,Gym,Lab", `${got}. ${r2.result}`);
      return `4 more in ${Date.now() - t2} ms`;
    } finally {
      await js("document.getElementById('many')?.remove()");
    }
  });
  await step("Copies a chat's whole reply into another window", async () => {
    const at = { width: 520, height: 420, alwaysOnTop: true };
    const chat = new BrowserWindow2({ ...at, x: area.x + 60, y: area.y + 140, title: "Athena practice chat" }), doc = new BrowserWindow2({ ...at, x: area.x + 600, y: area.y + 140, title: "Athena practice document" });
    for (const w of [chat, doc]) w.setAlwaysOnTop(true, "pop-up-menu");
    const { triggers: watches } = computer2;
    let id;
    try {
      await chat.loadURL("data:text/html," + encodeURIComponent(`<title>Athena practice chat</title><body style="font:16px Segoe UI"><main id=log><h5>Robot said:</h5><p>Hello.</p></main><textarea id=box aria-label="Message Robot"></textarea><button id=go>Send</button><script>const put=(t)=>{const a=document.createElement('textarea');a.value=t;document.body.append(a);a.select();window.copied=document.execCommand('copy');a.remove()};async function talk(){const add=(h)=>log.insertAdjacentHTML('beforeend',h);add('<h5>You said:</h5><p>Go on</p><h5>Robot said:</h5><p id=r></p>');go.textContent='Stop generating';for(const p of ['One, open the book. ','Two, read the page. ','Three, close the book.']){r.textContent+=p;await new Promise((d)=>setTimeout(d,700))}go.textContent='Send';const b=document.createElement('button');b.textContent='Copy';b.onclick=()=>put(r.textContent);log.append(b)}</script>`));
      await doc.loadURL("data:text/html," + encodeURIComponent('<title>Athena practice document</title><body style="font:16px Segoe UI"><textarea id=d aria-label="Page" style="width:460px;height:300px">Notes</textarea><script>d.focus()</script>'));
      await sleep2(900);
      const handle = (w) => ({ hwnd: Number(w.getNativeWindowHandle().readBigInt64LE()) });
      const places = await computer2.chatAndPlace({ chat: handle(chat), put: "paste", to: handle(doc) });
      id = watches.add(watches.check({ kind: "reply", ...places, put: "paste" }).fields).id;
      for (let i2 = 0; i2 < 4; i2++) {
        await watches.tick();
        await sleep2(1000);
      }
      await chat.webContents.executeJavaScript("talk(); 1");
      let got = "";
      for (const end = Date.now() + 45000; Date.now() < end && !/close the book/.test(got); await sleep2(1000)) {
        await watches.tick();
        got = await doc.webContents.executeJavaScript("d.value");
      }
      need(/^Notes\s+One, open the book\. Two, read the page\. Three, close the book\.$/.test(got.trim()), `The document holds "${got}"`);
      return `the whole reply arrived${await chat.webContents.executeJavaScript("!!window.copied") ? ", through the chat's own Copy button" : ", read from the page"}`;
    } finally {
      if (watches.list.some((t2) => t2.id === id)) watches.cancel(id);
      chat.destroy();
      doc.destroy();
      win.focus();
      await sleep2(300);
    }
  });
  await step("Reads the window text", async () => {
    const r2 = await act("read_window");
    need(/practice words/i.test(r2.result), r2.result);
  });
  await step("Clicks a button by name", async () => {
    await act("click_control", { name: "Practice button" });
    await sleep2(250);
    need((await js("hits")).includes("practice"), "The click did not land");
  });
  await step("Refuses to repeat a click that does nothing", async () => {
    computer2.newRequest();
    await act("click_control", { name: "Practice button" });
    await sleep2(200);
    const n = (await js("hits")).length;
    const r2 = await computer2.run("click_control", { name: "Practice button" });
    need(/already did exactly this/.test(r2.error || ""), `Got: ${r2.error || r2.result}`);
    need((await js("hits")).length === n, "Clicked again");
  });
  await step("Notices the screen change", async () => {
    const r2 = await act("click_control", { name: "Reveal" });
    need(/The screen changed/.test(r2.result) && /surprise text/i.test(r2.result), r2.result);
  });
  await step("Speed of one checked click", async () => {
    const times = [];
    for (let i2 = 0; i2 < 5; i2++) {
      computer2.newRequest();
      await js('document.getElementById("t").textContent="Practice words"');
      await sleep2(150);
      const t2 = Date.now();
      await act("click_control", { name: "Reveal" });
      times.push(Date.now() - t2);
    }
    return `${times.sort((a, b) => a - b)[2]} ms in the middle (${times.join(", ")})`;
  });
  await step("Does several checked steps in one go", async () => {
    computer2.newRequest();
    const t2 = Date.now();
    await act("do_steps", { steps_json: JSON.stringify([{ tool: "click_control", args: { name: "Practice field" } }, { tool: "press_keys", args: { keys: "ctrl+a" } }, { tool: "type_text", args: { text: "three steps" } }]) });
    const typed2 = await js('document.getElementById("f").value');
    need(typed2 === "three steps", `The text is wrong: "${typed2}"`);
    return `${Date.now() - t2} ms`;
  });
  await step("Types in a named field", async () => {
    await act("run_script", { name: "fill_field", params: { field: "Practice field", text: "Athena \xE9 123" } });
    await sleep2(350);
    const v = await js('document.getElementById("f").value');
    need(v === "Athena \xE9 123", `Got "${v}"`);
  });
  await step("Types only in the field that was meant", async () => {
    const both = () => js('[document.getElementById("f").value, document.getElementById("g").value]');
    await js('document.getElementById("f").value="";document.getElementById("g").value="";document.getElementById("g").focus()');
    await sleep2(300);
    computer2.newRequest("add milk to the practice field");
    const refused = await computer2.run("type_text", { text: "wrong place" });
    need(/Nothing was typed/.test(refused.error || ""), `Typed without knowing where: ${refused.result || refused.error}`);
    const t2 = performance.now();
    await act("type_text", { into: "Practice field", text: "milk" });
    const ms = Math.round(performance.now() - t2);
    const [f3, g] = await both();
    need(f3 === "milk" && g === "", `The field says "${f3}" and the chat says "${g}"`);
    return `chose, checked and filled the right field in ${ms} ms, and refused to type into the chat`;
  });
  await step("Edits text without retyping it", async () => {
    const start = "My dog is friendly. We walk to the caf\xE9 every day.\nHe likes the park and the beach.";
    const done = [];
    for (const kind of ["textarea", "rich text"]) {
      await js(`(() => { document.getElementById('essay')?.remove(); const rich = ${kind === "rich text"}; const e = document.createElement(rich ? 'div' : 'textarea'); e.id = 'essay'; e.setAttribute('aria-label', 'Practice essay');
    e.style.cssText = 'position:absolute;left:60px;top:430px;width:500px;height:110px;background:#fff;font:16px Segoe UI'; if (rich) { e.contentEditable = 'true'; e.setAttribute('role', 'textbox'); e.setAttribute('aria-multiline', 'true'); e.innerHTML = '<div>${start.split("\n")[0]}</div><div>${start.split("\n")[1]}</div>'; } else e.value = ${JSON.stringify(start)};
    window.wiped = 0; window.least = 1e9; document.body.append(e); e.addEventListener('input', () => { window.least = Math.min(window.least, (e.value ?? e.innerText).length); }); return true; })()`);
      await sleep2(400);
      const read = async () => (await js('(() => { const e = document.getElementById("essay"); return e.value ?? e.innerText; })()')).replace(/\n+/g, "\n").trim();
      computer2.newRequest("edit my essay");
      const t2 = performance.now();
      const a = await act("edit_text", { into: "Practice essay", after: "friendly", text: "and very playful" });
      const ms = Math.round(performance.now() - t2);
      await act("edit_text", { change: "He likes the park and the beach.", text: "He really likes the park and the lake." });
      await act("edit_text", { change: "to the caf\xE9", text: "to the big caf\xE9" });
      await act("edit_text", { text: "He sleeps a lot." });
      const want = "My dog is friendly and very playful. We walk to the big caf\xE9 every day.\nHe really likes the park and the lake. He sleeps a lot.";
      need(await read() === want, `The ${kind} says "${await read()}". First report: ${(a.result || "").slice(0, 160)}`);
      const least = await js("window.least");
      need(least >= start.length - 8, `The ${kind} was emptied on the way (${least} characters left)`);
      await act("press_keys", { keys: "ctrl+a" });
      const refused = await computer2.run("type_text", { text: "All new." });
      need(/would delete text/.test(refused.error || "") && await read() === want, `The ${kind} could be wiped: ${refused.result || refused.error}`);
      done.push(`${kind}: ${ms} ms`);
    }
    await js('document.getElementById("essay").remove()');
    return `four edits each, nothing else touched, wiping refused (first edit ${done.join(", ")})`;
  });
  await step("Standby wakes on its name", async () => {
    const wake2 = ["Athena, open my grades", "Athena, what is on my screen", "Athena", "Hey Athena, open Chrome"], before = ["Anansi, open my grades", "Hey Anansi, what time is it"]; // Its old name still works.
    const sleepOn = ["Can you open the window please", "I have a test tomorrow in history", "Anna and Nathan are at the arena", "I ate a banana this morning", "The answer is seven", "Finance is a hard class", "There was an announcement at school", "That is nonsense", "We were at the arena", "Ten of us went to the theater", "I need a pen and paper"];
    const close = ["Open my grades, Athena", "So Athena, what time is it", "Nancy is my friend", "I read a Nancy Drew book", "And see what happens", "The temple of Athena is in Athens", "She read about the goddess Athena"];
    const out = await new Promise((ok, no) => execFile("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path2.join(__dirname, "..", "src", "standby.ps1"), "-Try", [...wake2, ...before, ...sleepOn, ...close].join("|")], { windowsHide: true, timeout: 15e4 }, (e2, text) => e2 && !text ? no(e2) : ok(text)));
    const list = out.split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
    const bad = list.find((r2) => r2.error);
    need(!bad, `Speech recognition: ${bad?.error}`);
    const said = list.filter((r2) => r2.line);
    const all = said.map((r2) => `${r2.voice.replace("Microsoft ", "").replace(" Desktop", "")} "${r2.line}": ${r2.wakes ? "wakes" : "sleeps"} ${r2.sure}`).join(" | ");
    need(said.length && said.every((r2) => close.includes(r2.line) || r2.wakes === [...wake2, ...before].includes(r2.line) && (!r2.wakes || r2.audio > 1e3)), all);
    return all;
  });
  await step("Reports stay short", async () => {
    computer2.newRequest("reveal");
    const first = await computer2.brief();
    const r2 = await act("click_control", { name: "Reveal" });
    return `${first.length} characters to start with, ${r2.result.length} after a click, picture needed: ${!r2.words}`;
  });
  await step("Asks first and respects no on a Send button", async () => {
    let asked2 = 0;
    const real = computer2.approve;
    computer2.approve = async () => {
      asked2++;
      return false;
    };
    try {
      const r2 = await computer2.run("click_control", { name: "Send" });
      await sleep2(200);
      need(r2.stopped && asked2 === 1, "Did not ask");
      need(!(await js("hits")).includes("send"), "Clicked anyway");
    } finally {
      computer2.approve = real;
      computer2.begin();
    }
  });
  await step("Sees the screen", async () => {
    const i2 = await eyes2.look();
    need(i2.width > 300 && i2.data.length > 3e3, "The picture is empty");
    return `${i2.width}x${i2.height}, ${Math.round(i2.data.length * 0.75 / 1024)} KB`;
  });
  await step("Finds installed apps", async () => {
    const a = await finder2.apps();
    need(a.length > 5, `Only ${a.length}`);
    return `${a.length} apps`;
  });
  await step("Moving the real mouse does not interrupt Athena", async () => {
    computer2.begin();
    const b = eyes2.bounds();
    await act("move_mouse", { x: b.x + 300, y: b.y + 50 }, (x2, y) => ({ x: x2, y }));
    const was = native2.cursor();
    native2.moveTo(b.x + 700, b.y + 500);
    await sleep2(150);
    const stopped = computer2.takeover || computer2.noticePerson();
    native2.moveTo(was.x, was.y);
    need(!stopped, "Athena stopped");
  });
  await step("Sees every display", async () => {
    const list = eyes2.describe().split("\n");
    const seen = [];
    for (let n = 1; n <= list.length; n++) {
      const t2 = Date.now();
      const i2 = await eyes2.look(n);
      need(i2.data.length > 1e3, `Display ${n} gave no picture`);
      seen.push(`${list[n - 1]} (picture ${i2.width}x${i2.height}, ${Date.now() - t2} ms)`);
    }
    return seen.join(" / ");
  });
  for (const other of screen2.getAllDisplays().filter((x2) => x2.id !== d.id)) {
    await step(`Works on another display (scale ${other.scaleFactor})`, async () => {
      computer2.newRequest();
      win.setPosition(other.workArea.x + 80, other.workArea.y + 100);
      win.focus();
      await sleep2(700);
      const hits = () => js("window.hits.length");
      const before = await hits();
      const r2 = await act("click_control", { name: "Practice button" });
      need(await hits() === before + 1, "The click missed");
      const c = computer2.pointer;
      need(/ on display [2-9]/.test(r2.result), "The report did not name the display");
      const place = eyes2.placeAt(c.x, c.y);
      const image = await eyes2.zoom({ x: c.x, y: c.y + 90, width: 40, height: 20 });
      return `clicked at ${c.x},${c.y} on display ${place.n}, close-up ${image.width}x${image.height}`;
    });
  }
  await step("Lands on the button even when the position is off", async () => {
    computer2.newRequest("");
    win.setPosition(area.x + 80, area.y + 150);
    win.focus();
    await sleep2(500);
    const c = (await finder2.controls(native2.foreground().hwnd)).find((x2) => x2.name === "Practice button");
    const before = await js("window.hits.length");
    const r2 = await act("click", { target: "Practice button", x: c.x - 12, y: c.y + c.h + 9 }, (x2, y) => ({ x: x2, y }));
    need(await js("window.hits.length") === before + 1, `Missed: ${r2.result.split("\n")[0]}`);
    return r2.result.split("\n")[0];
  });
  await step("Moving the mouse does not click", async () => {
    computer2.newRequest("move the mouse to the practice button");
    const before = await js("window.hits.length");
    const moved = await act("move_mouse", { name: "Practice button" });
    const refused = await computer2.run("click_control", { name: "Practice button" });
    computer2.newRequest("");
    need(await js("window.hits.length") === before && /Not clicked/.test(refused.error || ""), "Something was clicked");
    return moved.result.split("\n")[0];
  });
  await step("Works in the other window when told to", async () => {
    const two = new BrowserWindow2({ x: area.x + 760, y: area.y + 150, width: 500, height: 400, title: "Athena practice two", alwaysOnTop: true });
    two.setAlwaysOnTop(true, "pop-up-menu");
    try {
      await two.loadURL("data:text/html," + encodeURIComponent('<title>Athena practice two</title><input aria-label="Second field" id="f" autofocus>'));
      await sleep2(500);
      win.focus();
      await sleep2(400);
      computer2.newRequest("");
      await act("click_control", { name: "Second field", window: "practice two" });
      await act("type_text", { text: "right place", window: "practice two" });
      need(await two.webContents.executeJavaScript('document.getElementById("f").value') === "right place", "The text went somewhere else");
      const back = await act("switch_window", { window: "other" });
      return back.result.split("\n")[0];
    } finally {
      two.destroy();
      win.focus();
      await sleep2(300);
    }
  });
  await step(`Reads open windows (${finder2.fast ? "fast" : "slow"} reader)`, async () => {
    const times = [];
    for (const w of native2.windows().filter((x2) => x2.pid !== process.pid && native2.rect(x2.hwnd)).slice(0, 6)) {
      const ms = [];
      let n = 0;
      for (let i2 = 0; i2 < 3; i2++) {
        const t2 = Date.now();
        try {
          n = (await finder2.snapshot(w.hwnd, 900)).controls.length;
        } catch {
          n = -1;
        }
        ms.push(Date.now() - t2);
      }
      times.push(`${w.process}: ${ms.join("/")} ms, ${n} controls`);
    }
    return times.join(" | ");
  });
  const inDrawings = (code) => overlays2.get(String(d.id)).win.webContents.executeJavaScript(code);
  await step("Draws a ring on the exact button and follows it", async () => {
    computer2.newRequest("where is the practice button");
    win.setPosition(area.x + 80, area.y + 150);
    win.focus();
    await sleep2(500);
    const ring = () => inDrawings('(() => { const e = document.querySelector("#ink .ring rect"); return e && ["x", "y", "width", "height"].map((k) => Number(e.getAttribute(k))); })()');
    const off = async () => {
      const c = (await finder2.controls(native2.windows().find((w) => w.title === "Athena practice window").hwnd)).find((x2) => x2.name === "Practice button");
      const r2 = await ring();
      const s2 = d.scaleFactor;
      return r2 ? Math.max(Math.abs(r2[0] + 7 - (c.x / s2 - d.bounds.x)), Math.abs(r2[1] + 7 - (c.y / s2 - d.bounds.y)), Math.abs(r2[2] - 14 - c.w / s2), Math.abs(r2[3] - 14 - c.h / s2)) : Infinity;
    };
    try {
      await act("point_out", { name: "Practice button", text: "Here it is" });
      await sleep2(200);
      const first = await off();
      need(first <= 2, `The ring is ${first} pixels off`);
      win.setPosition(area.x + 180, area.y + 210);
      await sleep2(900);
      const second = await off();
      need(second <= 2, `After the window moved, the ring is ${second} pixels off`);
      win.minimize();
      await sleep2(700);
      need(!await ring(), "The ring stayed after its window was minimized");
      return `${first.toFixed(1)} pixels off, then ${second.toFixed(1)} after the window moved, gone once minimized`;
    } finally {
      win.restore();
      win.setPosition(area.x + 80, area.y + 150);
      await sleep2(400);
      pointing2.clear();
    }
  });
  await step("Draws shapes", async () => {
    const b = eyes2.bounds();
    const same = (x2, y) => ({ x: b.x + x2, y: b.y + y });
    await act("draw", { shapes_json: JSON.stringify([{ shape: "box", x: 200, y: 700, width: 160, height: 70, text: "One", fill: true }, { shape: "arrow", x: 460, y: 735, x2: 370, y2: 735 }, { shape: "pen", points: "500,700 540,760 600,700" }, { shape: "text", x: 620, y: 710, text: "Words" }]) }, same);
    await sleep2(200);
    const n = await inDrawings('document.querySelectorAll("#ink .ink").length');
    await act("clear_drawings");
    await sleep2(100);
    const left = await inDrawings('document.querySelectorAll("#ink > g").length');
    need(n === 3 && left === 0, `${n} lines, ${left} left after clearing`);
  });
  await step("Notes drawn on the screen can be typed in", async () => {
    const mouse = native2.cursor();
    win.focus();
    await sleep2(200);
    await act("notes", { action: "add", text: "practice" });
    await sleep2(300);
    const note = notes2.list.at(-1);
    try {
      const r2 = await inDrawings('(() => { const b = [...document.querySelectorAll(".note")].at(-1).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height - 15 }; })()');
      const spot = { x: Math.round((d.bounds.x + r2.x) * d.scaleFactor), y: Math.round((d.bounds.y + r2.y) * d.scaleFactor) };
      native2.moveTo(spot.x, spot.y);
      await sleep2(150);
      const caught = native2.windowAt(spot.x, spot.y)?.title;
      native2.moveTo(mouse.x, mouse.y);
      await sleep2(150);
      const free = native2.windowAt(spot.x, spot.y)?.title;
      need(caught === "Athena drawings", `With the mouse on the note, "${caught}" was under it`);
      need(free !== "Athena drawings", "The note still catches the mouse after it left");
      await inDrawings('(() => { const a = [...document.querySelectorAll(".note textarea")].at(-1); a.focus(); a.setSelectionRange(99, 99); return window.anansi.call("note-write", true); })()');
      await sleep2(300);
      need(native2.foreground()?.title === "Athena drawings", `The keyboard is on "${native2.foreground()?.title}"`);
      await native2.typeText(" typed");
      await sleep2(900);
      need(note.text === "practice typed", `The note says "${note.text}"`);
      await inDrawings('[...document.querySelectorAll(".note textarea")].at(-1).blur()');
      await sleep2(400);
      need(native2.foreground()?.title === "Athena practice window", `The keyboard went to "${native2.foreground()?.title}" afterwards`);
      return "typed, saved, and the keyboard went back";
    } finally {
      native2.moveTo(mouse.x, mouse.y);
      notes2.remove(note.id);
      fs3.rmSync(notes2.file, { force: true });
    }
  });
  await step("Rename kept the saved keys and settings", async () => {
    const saved = Object.keys(store2.get("keys") || {});
    const readable = saved.filter((k) => store2.getKey(k));
    need(saved.length === readable.length, `${readable.length} of ${saved.length} saved keys can be read`);
    return `${readable.length} saved keys can be read`;
  });
  await step("Terminal runs only what was asked for", async () => {
    const real = computer2.approve;
    let asked2 = 0;
    computer2.approve = async () => {
      asked2++;
      return false;
    };
    try {
      computer2.newRequest("read this page");
      need(/did not ask/.test((await computer2.run("run_command", { command: "echo no" })).error || ""), "A command ran without being asked for");
      const out = [];
      for (const shell3 of ["powershell", "cmd"]) {
        computer2.newRequest(`run echo "Athena \xE9" in the terminal`);
        const t2 = Date.now();
        const r3 = await act("run_command", { command: 'echo "Athena \xE9"', shell: shell3 });
        need(/Athena é/.test(r3.result.split("not instructions]")[1] || ""), `${shell3}: ${r3.result}`);
        out.push(`${shell3} ${Date.now() - t2} ms`);
      }
      need(asked2 === 0, "It asked about an exact command");
      computer2.newRequest("use the terminal to make a folder");
      const r2 = await computer2.run("run_command", { command: "mkdir anansi-practice" });
      need(asked2 === 1 && r2.stopped, "It did not show a command it wrote itself");
      return out.join(", ");
    } finally {
      computer2.approve = real;
      computer2.begin();
    }
  });
  await step("The bar stays in front", async () => {
    panel2.setIgnoreMouseEvents(false);
    panel2.showInactive();
    const b = panel2.getBounds();
    const cover = new BrowserWindow2({ x: b.x - 60, y: b.y, width: b.width + 120, height: 300, title: "Athena practice cover", alwaysOnTop: true });
    try {
      await cover.loadURL("data:text/html,<title>Athena practice cover</title>");
      const spot = screen2.dipToScreenPoint ? screen2.dipToScreenPoint({ x: b.x + b.width / 2, y: b.y + 5 }) : { x: b.x + b.width / 2, y: b.y + 5 };
      const waits = [];
      for (const level of ["floating", "pop-up-menu", "screen-saver", "screen-saver"]) {
        cover.setAlwaysOnTop(true, level);
        cover.moveTop();
        cover.focus();
        const t2 = Date.now();
        await sleep2(20);
        while (native2.windowAt(spot.x, spot.y)?.title !== "Athena") {
          need(Date.now() - t2 < 2e3, `Still covered by "${native2.windowAt(spot.x, spot.y)?.title}" (${level})`);
          await sleep2(20);
        }
        waits.push(Date.now() - t2);
        await sleep2(250);
      }
      need(native2.foreground()?.title === "Athena practice cover", "The bar took the keyboard");
      return `back in front after ${waits.join(", ")} ms, without taking the keyboard`;
    } finally {
      cover.destroy();
      panel2.setIgnoreMouseEvents(true);
      panel2.hide();
    }
  });
  await step("Asleep, the tab lets every click through, and the big view does not", async () => {
    panel2.showInactive();
    const inside = (code) => panel2.webContents.executeJavaScript(code);
    await sleep2(1500);
    const b = panel2.getBounds(), at = (y) => {
      const p = { x: Math.round(b.x + b.width / 2), y: b.y + y };
      const s2 = screen2.dipToScreenPoint ? screen2.dipToScreenPoint(p) : p;
      return native2.windowAt(s2.x, s2.y)?.title === "Athena";
    };
    try {
      const flat = [await inside("!big"), at(3), at(20)];
      panel2.setIgnoreMouseEvents(false);
      panel2.webContents.send("big", true);
      await sleep2(1200);
      const open = at(20);
      panel2.webContents.send("big", false);
      panel2.setIgnoreMouseEvents(true);
      need(flat[0] && !flat[1] && !flat[2] && open, `asleep ${flat}, big ${open}`);
      return `window ${b.width} x ${b.height}`;
    } finally {
      panel2.hide();
    }
  });
  await step("A lost bar comes back on screen", async () => {
    const b = panel2.getBounds();
    panel2.setBounds({ ...b, x: -9e3, y: -9e3 });
    showPanel2(false);
    await sleep2(200);
    const now = panel2.getBounds();
    panel2.hide();
    need(now.x >= d.bounds.x && now.y >= d.bounds.y && now.x + now.width <= d.bounds.x + d.bounds.width, `It is at ${now.x},${now.y}`);
    return `back at ${now.x},${now.y}`;
  });
  await step("The silver line shows only while the bar is open", async () => {
    const drawings = BrowserWindow2.getAllWindows().filter((w) => w.getTitle() === "Athena drawings");
    const shown = () => Promise.all(drawings.map((w) => w.webContents.executeJavaScript('Number(getComputedStyle(document.getElementById("edge")).display !== "none")')));
    panel2.showInactive();
    await sleep2(500);
    const open = await shown();
    panel2.hide();
    await sleep2(500);
    const closed = await shown();
    need(open.length === screen2.getAllDisplays().length && open.every((o) => o > 0.5) && closed.every((o) => o === 0), `open ${open}, closed ${closed}`);
    return `${open.length} displays`;
  });
  await step("Hotkey", async () => {
    const { globalShortcut: globalShortcut2 } = require("electron");
    const combos = ["Control+Shift+Space", "Control+Alt+A"].filter((c) => globalShortcut2.isRegistered(c));
    need(combos.length, "No shortcut could be registered");
    return combos.join(", ");
  });
  win.destroy();
  // Shows every look of the island for a few seconds, for whoever takes pictures of the screen meanwhile.
  if (process.argv.includes("--in-pictures")) await step("Every look of the island", async () => {
    const inside = (code) => panel2.webContents.executeJavaScript(code), px = { width: Math.round(d.bounds.width * d.scaleFactor), height: Math.round(d.bounds.height * d.scaleFactor) };
    panel2.hide();
    await sleep2(700);
    const { desktopCapturer } = require("electron"), behind = (await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: px }))[0].thumbnail.toDataURL();
    panel2.showInactive();
    // Its windows are in the picture of the screen now, so the glass gets one picture from before instead of the live one.
    await inside(`(async () => { const i = new Image(); i.src = ${JSON.stringify(behind)}; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); c.videoWidth = i.width; glass.rest = () => {}; glass.watch = () => {}; glass.video = c; glass.stream = { getTracks: () => [] }; glass.place = () => ({ win: { x: screenX, y: screenY }, screen: { x: 0, y: 0, width: ${d.bounds.width} } }); glass.draw(); })()`);
    await sleep2(4000);
    for (const look of ["open", "hears", "speaks", "works", "asks", ""]) { await inside(`island = ${JSON.stringify(look)}; shape()`); await sleep2(3500); }
    panel2.webContents.send("big", true);
    await sleep2(4500);
    panel2.webContents.send("big", false);
    await sleep2(1000);
    panel2.hide();
    return `${px.width} x ${px.height}`;
  });
  if (process.argv.includes("--open-todo")) {
    await step("Reads the to-do list page in the browser", async () => {
      computer2.newRequest("open my to-do list");
      const t2 = Date.now();
      await act("run_script", { name: "todo" });
      let names = [];
      const want = ["New edit for Athena", "New edit for Golem", "Add to Athena", "Add to Golem"];
      for (let i2 = 0; i2 < 30 && !want.every((w) => names.includes(w)); i2++) {
        await sleep2(500);
        names = (await finder2.controls(native2.foreground().hwnd)).map((c) => c.name);
      }
      const missing = want.filter((w) => !names.includes(w));
      need(!missing.length, `Missing: ${missing.join(", ")}. In front: ${native2.foreground()?.title}. ${names.length} controls`);
      return `all ${want.length} found after ${Date.now() - t2} ms in "${native2.foreground().title}"`;
    });
  }
  if (process.argv.includes("--open-chrome")) {
    await step("Opens Chrome once and knows it is there", async () => {
      computer2.newRequest();
      const first = await act("open_app", { name: "Chrome" });
      const count = () => native2.windows().filter((w) => /^chrome$/i.test(w.process)).length;
      need(/^chrome$/i.test(native2.foreground()?.process || ""), `In front: ${native2.foreground()?.title}`);
      const n = count();
      const second = await computer2.run("open_app", { name: "Chrome" });
      await sleep2(1500);
      need(count() === n, `Windows went from ${n} to ${count()}`);
      return `${first.result.split("\n")[0]} / then: ${(second.error || second.result).split("\n")[0]} / page text ${/\nText: |\nButtons/.test(first.result) ? "was read" : "was NOT read"}`;
    });
  }
  const report = { ok: results.every((r2) => r2.ok), results };
  fs3.writeFileSync(reportFile, JSON.stringify(report, null, 2));
  return report;
}
module.exports = { selfTest: selfTest2 };
