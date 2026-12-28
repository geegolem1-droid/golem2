var { spawn: spawn2 } = require("node:child_process");
var readline = require("node:readline");
var ControlFinder2 = class {
  constructor(scriptPath, log = () => {
  }) {
    this.scriptPath = scriptPath;
    this.log = log;
    this.pending = /* @__PURE__ */ new Map();
    this.nextId = 1;
    this.failures = 0;
  }
  start() {
    if (this.child || this.failures >= 3) return;
    const child = spawn2("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", this.scriptPath], { windowsHide: true });
    this.child = child;
    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        return;
      }
      if (msg.ready) {
        this.failures = 0;
        this.fast = msg.fast;
        return;
      }
      const waiting = this.pending.get(msg.id);
      if (!waiting) return;
      this.pending.delete(msg.id);
      if (msg.ok) waiting.resolve(msg.result);
      else waiting.reject(new Error(msg.error));
    });
    child.stdin.on("error", () => {
    });
    child.stderr.on("data", (d) => this.log(`control finder: ${d}`));
    const ended = () => {
      if (this.child !== child) return;
      this.child = null;
      this.failures++;
      for (const w of this.pending.values()) w.reject(new Error("The control finder stopped"));
      this.pending.clear();
    };
    child.on("error", ended);
    child.on("exit", ended);
  }
  request(op, args = {}, timeoutMs = 6e3) {
    this.start();
    if (!this.child) return Promise.reject(new Error("Control names are not available on this computer"));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("Reading the controls took too long"));
        if (op === "snapshot" || op === "controls") this.restart();
      }, timeoutMs);
      this.pending.set(id, { resolve: (v) => {
        clearTimeout(timer);
        resolve(v);
      }, reject: (e2) => {
        clearTimeout(timer);
        reject(e2);
      } });
      this.child.stdin.write(JSON.stringify({ id, op, ...args }) + "\n");
    });
  }
  // One stuck app must not block every later request.
  restart() {
    const child = this.child;
    this.child = null;
    for (const w of this.pending.values()) w.reject(new Error("The control finder restarted"));
    this.pending.clear();
    child?.kill();
    this.start();
  }
  async snapshot(hwnd, max = 1500) {
    const s2 = await this.request("snapshot", { hwnd, max }, 5e3);
    return { ...s2, controls: Array.isArray(s2.controls) ? s2.controls : s2.controls ? [s2.controls] : [] };
  }
  controls(hwnd) {
    return this.request("controls", { hwnd }).then((r2) => Array.isArray(r2) ? r2 : r2 ? [r2] : []);
  }
  // The words that are no button or field, with their places.
  labels(hwnd) {
    return this.request("labels", { hwnd }, 3e3).then((r2) => Array.isArray(r2) ? r2 : r2 ? [r2] : []);
  }
  at(x2, y) {
    return this.request("at", { x: Math.round(x2), y: Math.round(y) }, 900);
  }
  // Where in a control a click really reaches it, and whether something else is on top.
  spot(hwnd, c) {
    return this.request("spot", { hwnd, x: c.x, y: c.y, w: c.w, h: c.h, name: c.name || "", type: c.type }, 900);
  }
  // Uses a control without any mouse, for windows the person is not in.
  press(hwnd, c) {
    return this.request("press", { hwnd, x: c.x, y: c.y, w: c.w, h: c.h, name: c.name || "", type: c.type }, 2500);
  }
  // Scrolls a control that is on the page but out of sight into view, by its exact name.
  reveal(hwnd, name) {
    return this.request("reveal", { hwnd, name: String(name) }, 2500);
  }
  // A chat as text, also what is scrolled out of sight. See src/chat.js.
  async chat(hwnd, max = 60000) {
    const c = await this.request("chat", { hwnd, max }, 8e3);
    const list = (v) => Array.isArray(v) ? v : v ? [v] : [];
    return { ...c, text: c.text || "", fields: list(c.fields), buttons: list(c.buttons) };
  }
  pressLast(hwnd, name) {
    return this.request("presslast", { hwnd, name: String(name) }, 2500);
  }
  // Puts the cursor next to words in the selected field, or selects some of them.
  caret({ find = "", start = 0, length = 0, end = false }) {
    return this.request("caret", { find, start, length, end }, 3e3);
  }
  focused() {
    return this.request("focused", {}, 900);
  }
  async apps() {
    return this.appList ||= await this.request("apps", {}, 15e3);
  }
  // The folder that is open in File Explorer, and what is selected in it: the window in front, or else the one nearest to the front.
  async folder(front, open = []) {
    const list = [].concat(await this.request("folder", {}, 6e3) || []).map((f3) => ({ ...f3, picked: [].concat(f3.picked || []) }));
    for (const hwnd of [front, ...open]) {
      const mine = list.filter((f3) => f3.hwnd === hwnd);
      // Tabs of one window have the same number. The one that is seen gives the window its name.
      const seen = mine.length > 1 ? mine.filter((f3) => f3.title && (f3.title === f3.name || f3.title.startsWith(f3.name + " "))) : mine;
      if (seen.length === 1) return { folder: seen[0].folder, picked: seen[0].picked };
      if (mine.length > 1) throw new Error("More than one folder is open as tabs there, and it is not clear which one is meant. Ask for the name of the folder.");
    }
    return null;
  }
  launch(app2) {
    return this.request("launch", { app: app2 }, 1e4);
  }
  stop() {
    const child = this.child;
    this.child = null;
    child?.kill();
  }
};
var clean2 = (s2) => String(s2 || "").toLowerCase().replace(/&/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function matchControl(controls, name, type) {
  const full = clean2(name);
  const want = controls.some((c) => clean2(c.name) === full) ? full : full.replace(/^(the|a|an|my) /, "").replace(/ (button|link|tab|icon|menu|field|box|checkbox)$/, "") || full;
  if (!want) return [];
  const wantType = clean2(type).replace(/ /g, "");
  const scored = [];
  for (const c of controls) {
    const label = clean2(c.name) || clean2(c.id);
    if (!label) continue;
    let score = 0;
    if (label === want) score = 100;
    else if (label.startsWith(want + " ")) score = 80;
    else if ((" " + label + " ").includes(" " + want + " ")) score = 65;
    else if (want.split(" ").every((w) => (" " + label + " ").includes(" " + w + " "))) score = 50;
    else if (label.length > 3 && (" " + want + " ").includes(" " + label + " ")) score = 35;
    if (!score) continue;
    if (wantType) score += clean2(c.type).replace(/ /g, "") === wantType ? 15 : -15;
    if (!c.enabled) score -= 25;
    if (c.page) score += 24;
    score -= Math.min(10, label.length / 20);
    scored.push({ ...c, score });
  }
  return scored.sort((a, b) => b.score - a.score);
}
function markPage(controls) {
  const page = controls.filter((c) => c.type === "Document" && c.w > 200 && c.h > 150).sort((a, b) => b.w * b.h - a.w * a.h)[0];
  if (!page) return controls;
  return controls.map((c) => {
    const x2 = c.x + c.w / 2, y = c.y + c.h / 2;
    return { ...c, page: c !== page && x2 >= page.x && x2 <= page.x + page.w && y >= page.y && y <= page.y + page.h };
  });
}
module.exports = { ControlFinder: ControlFinder2, matchControl, markPage, clean: clean2 };
