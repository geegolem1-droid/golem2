var { EXTENDED, parseCombo } = require('./keys');
var { drag } = require('./drag');
var sleep2 = (ms) => new Promise((r2) => setTimeout(r2, ms));
function createWindowsNative2() {
  const koffi = require("koffi");
  const user32 = koffi.load("user32.dll");
  const kernel32 = koffi.load("kernel32.dll");
  const POINT = koffi.struct("POINT", { x: "long", y: "long" });
  const MOUSEINPUT = koffi.struct("MOUSEINPUT", { dx: "long", dy: "long", mouseData: "uint32", dwFlags: "uint32", time: "uint32", dwExtraInfo: "uintptr_t" });
  const KEYBDINPUT = koffi.struct("KEYBDINPUT", { wVk: "uint16", wScan: "uint16", dwFlags: "uint32", time: "uint32", dwExtraInfo: "uintptr_t" });
  const INPUT = koffi.struct("INPUT", { type: "uint32", u: koffi.union({ mi: MOUSEINPUT, ki: KEYBDINPUT }) });
  const INPUT_SIZE = koffi.sizeof(INPUT);
  const SendInput = user32.func("uint32 __stdcall SendInput(uint32 n, INPUT *inputs, int size)");
  const SetCursorPos = user32.func("bool __stdcall SetCursorPos(int x, int y)");
  const GetCursorPos = user32.func("bool __stdcall GetCursorPos(_Out_ POINT *p)");
  const GetAsyncKeyState = user32.func("int16 __stdcall GetAsyncKeyState(int vk)");
  const MapVirtualKeyW = user32.func("uint32 __stdcall MapVirtualKeyW(uint32 code, uint32 type)");
  const GetForegroundWindow = user32.func("intptr_t __stdcall GetForegroundWindow()");
  const SetForegroundWindow = user32.func("bool __stdcall SetForegroundWindow(intptr_t hwnd)");
  const ShowWindow = user32.func("bool __stdcall ShowWindow(intptr_t hwnd, int cmd)");
  const IsIconic = user32.func("bool __stdcall IsIconic(intptr_t hwnd)");
  const IsWindowVisible = user32.func("bool __stdcall IsWindowVisible(intptr_t hwnd)");
  const GetWindowTextW = user32.func("int __stdcall GetWindowTextW(intptr_t hwnd, _Out_ uint16_t *buf, int max)");
  const GetWindowThreadProcessId = user32.func("uint32 __stdcall GetWindowThreadProcessId(intptr_t hwnd, _Out_ uint32 *pid)");
  const RECT = koffi.struct("RECT", { left: "long", top: "long", right: "long", bottom: "long" });
  const GetWindowRect = user32.func("bool __stdcall GetWindowRect(intptr_t hwnd, _Out_ RECT *r)");
  const GetWindowLongW = user32.func("int32 __stdcall GetWindowLongW(intptr_t hwnd, int index)");
  const DwmGetWindowAttribute = koffi.load("dwmapi.dll").func("int32 __stdcall DwmGetWindowAttribute(intptr_t hwnd, uint32 attribute, _Out_ uint32 *value, uint32 size)");
  const WindowFromPoint = user32.func("intptr_t __stdcall WindowFromPoint(POINT p)");
  const GetAncestor = user32.func("intptr_t __stdcall GetAncestor(intptr_t hwnd, uint32 flags)");
  const GetWindow = user32.func("intptr_t __stdcall GetWindow(intptr_t hwnd, uint32 cmd)");
  const SetWindowPos = user32.func("bool __stdcall SetWindowPos(intptr_t hwnd, intptr_t after, int x, int y, int w, int h, uint32 flags)");
  const EnumWindowsProc = koffi.proto("bool __stdcall EnumWindowsProc(intptr_t hwnd, intptr_t lparam)");
  const EnumWindows = user32.func("bool __stdcall EnumWindows(EnumWindowsProc *cb, intptr_t lparam)");
  const PostMessageW = user32.func("bool __stdcall PostMessageW(intptr_t hwnd, uint32 msg, uintptr_t w, intptr_t l)");
  const FindWindowW = user32.func("intptr_t __stdcall FindWindowW(str16 cls, str16 title)");
  const FindWindowExW = user32.func("intptr_t __stdcall FindWindowExW(intptr_t parent, intptr_t after, str16 cls, str16 title)");
  const GetClassNameW = user32.func("int __stdcall GetClassNameW(intptr_t hwnd, _Out_ uint16_t *buf, int max)");
  const OpenProcess = kernel32.func("intptr_t __stdcall OpenProcess(uint32 access, bool inherit, uint32 pid)");
  const CloseHandle = kernel32.func("bool __stdcall CloseHandle(intptr_t h)");
  const QueryFullProcessImageNameW = kernel32.func("bool __stdcall QueryFullProcessImageNameW(intptr_t h, uint32 flags, _Out_ uint16_t *buf, _Inout_ uint32 *size)");
  const LASTINPUTINFO = koffi.struct("LASTINPUTINFO", { cbSize: "uint32", dwTime: "uint32" });
  const GetLastInputInfo = user32.func("bool __stdcall GetLastInputInfo(_Inout_ LASTINPUTINFO *info)");
  const GetTickCount = kernel32.func("uint32 __stdcall GetTickCount()");
  const winmm = koffi.load("winmm.dll");
  const timeBeginPeriod = winmm.func("uint32 __stdcall timeBeginPeriod(uint32 ms)");
  const timeEndPeriod = winmm.func("uint32 __stdcall timeEndPeriod(uint32 ms)");
  const GetSystemMetrics = user32.func("int __stdcall GetSystemMetrics(int index)");
  let sentTick = 0;
  const send = (events) => {
    if (!events.length) return;
    const sent = SendInput(events.length, events, INPUT_SIZE);
    sentTick = GetTickCount();
    if (sent !== events.length) throw new Error("Windows blocked the input. The window in front may be running as administrator.");
  };
  const mouse = (dwFlags, mouseData = 0) => ({ type: 0, u: { mi: { dx: 0, dy: 0, mouseData: mouseData >>> 0, dwFlags, time: 0, dwExtraInfo: 0 } } });
  const moveEvent = (x2, y) => {
    const left = GetSystemMetrics(76), top = GetSystemMetrics(77), width = GetSystemMetrics(78), height = GetSystemMetrics(79);
    return { type: 0, u: { mi: { dx: Math.ceil((Math.round(x2) - left) * 65536 / width), dy: Math.ceil((Math.round(y) - top) * 65536 / height), mouseData: 0, dwFlags: 1 | 16384 | 32768, time: 0, dwExtraInfo: 0 } } };
  };
  const cursorNow = () => {
    const p = {};
    GetCursorPos(p);
    return { x: p.x, y: p.y };
  };
  const borrow = async (x2, y, work) => {
    timeBeginPeriod(1);
    const from = cursorNow();
    send([moveEvent(x2, y)]);
    let at = { x: x2, y };
    try {
      at = await work() || at;
    } finally {
      const now = cursorNow();
      const drift = { x: now.x - Math.round(at.x), y: now.y - Math.round(at.y) };
      const small = Math.hypot(drift.x, drift.y) < 200;
      send([moveEvent(from.x + (small ? drift.x : 0), from.y + (small ? drift.y : 0))]);
      timeEndPeriod(1);
    }
  };
  const key = (vk, up) => ({
    type: 1,
    u: { ki: { wVk: vk, wScan: MapVirtualKeyW(vk, 0), dwFlags: (EXTENDED.has(vk) ? 1 : 0) | (up ? 2 : 0), time: 0, dwExtraInfo: 0 } }
  });
  const unicode = (code, up) => ({ type: 1, u: { ki: { wVk: 0, wScan: code, dwFlags: 4 | (up ? 2 : 0), time: 0, dwExtraInfo: 0 } } });
  const BUTTON = { left: [2, 4], right: [8, 16], middle: [32, 64] };
  const readTitle = (hwnd) => {
    const buf = new Uint16Array(512);
    const n = GetWindowTextW(hwnd, buf, 512);
    return Buffer.from(buf.buffer, 0, n * 2).toString("utf16le");
  };
  const readPid = (hwnd) => {
    const pid = [0];
    GetWindowThreadProcessId(hwnd, pid);
    return pid[0];
  };
  const processName = (pid) => {
    const h2 = OpenProcess(4096, false, pid);
    if (!h2) return "";
    try {
      const buf = new Uint16Array(1024);
      const size = [1024];
      if (!QueryFullProcessImageNameW(h2, 0, buf, size)) return "";
      return Buffer.from(buf.buffer, 0, size[0] * 2).toString("utf16le").split("\\").pop().replace(/\.exe$/i, "");
    } finally {
      CloseHandle(h2);
    }
  };
  const readRect = (hwnd) => {
    const r2 = {};
    return GetWindowRect(hwnd, r2) ? { x: r2.left, y: r2.top, width: r2.right - r2.left, height: r2.bottom - r2.top } : null;
  };
  const isCloaked = (hwnd) => {
    const v = [0];
    return DwmGetWindowAttribute(hwnd, 14, v, 4) === 0 && v[0] !== 0;
  };
  const describe = (hwnd) => {
    const pid = readPid(hwnd);
    return { hwnd: Number(hwnd), title: readTitle(hwnd), pid, process: processName(pid) };
  };
  const readClass = (hwnd) => {
    const buf = new Uint16Array(64);
    const n = GetClassNameW(hwnd, buf, 64);
    return Buffer.from(buf.buffer, 0, n * 2).toString("utf16le");
  };
  // What src/drag.js needs from the mouse and keyboard.
  const hand = {
    to: (x2, y) => send([moveEvent(x2, y)]),
    down: (button) => send([mouse(BUTTON[button][0])]),
    up: (button, x2, y) => send([moveEvent(x2, y), mouse(BUTTON[button][1])]),
    key: (name, down) => send([key(parseCombo(name)[0], !down)]),
    escape: () => send([key(27, false), key(27, true)])
  };
  return {
    cursor() {
      const p = {};
      GetCursorPos(p);
      return { x: p.x, y: p.y };
    },
    moveTo(x2, y) {
      SetCursorPos(Math.round(x2), Math.round(y));
    },
    buttonDown(button = "left") {
      send([mouse(BUTTON[button][0])]);
    },
    buttonUp(button = "left") {
      send([mouse(BUTTON[button][1])]);
    },
    wheel(dy, dx = 0) {
      const events = [];
      if (dy) events.push(mouse(2048, dy));
      if (dx) events.push(mouse(4096, dx));
      send(events);
    },
    pressCombo(combo) {
      const codes = parseCombo(combo);
      send([...codes.map((c) => key(c, false)), ...codes.slice().reverse().map((c) => key(c, true))]);
    },
    // Milliseconds since the person last used the mouse or keyboard. Infinity when the last input was Athena's own.
    personIdle() {
      const info = { cbSize: 8, dwTime: 0 };
      if (!GetLastInputInfo(info)) return Infinity;
      return Math.abs(info.dwTime - sentTick | 0) <= 32 ? Infinity : GetTickCount() - info.dwTime >>> 0;
    },
    sinceSent: () => GetTickCount() - sentTick >>> 0,
    info: (hwnd) => describe(hwnd),
    // One exact click with Athena's own pointer. The person's pointer is back before they notice.
    tap: (x2, y, button = "left", count = 1) => borrow(x2, y, async () => {
      await sleep2(8);
      const events = [moveEvent(x2, y)];
      for (let i2 = 0; i2 < count; i2++) events.push(mouse(BUTTON[button][0]), mouse(BUTTON[button][1]));
      send(events);
      await sleep2(4);
    }),
    wheelAt: (x2, y, dy, dx = 0, times = 1) => borrow(x2, y, async () => {
      const events = [moveEvent(x2, y)];
      for (let i2 = 0; i2 < times; i2++) events.push(mouse(dy ? 2048 : 4096, dy || dx));
      send(events);
      await sleep2(4);
    }),
    // Drags with Athena's own pointer. The person's pointer is back as soon as the thing is dropped.
    dragAt: (p, q, options = {}) => borrow(p.x, p.y, () => drag(hand, p, q, options)),
    drag: (p, q, options = {}) => drag(hand, p, q, options),
    // Clicks with keys held, such as Ctrl to pick several files.
    tapWith: (x2, y, keys) => borrow(x2, y, async () => {
      const codes = parseCombo(keys);
      await sleep2(8);
      send([moveEvent(x2, y), ...codes.map((c) => key(c, false)), mouse(BUTTON.left[0]), mouse(BUTTON.left[1]), ...codes.slice().reverse().map((c) => key(c, true))]);
      await sleep2(4);
    }),
    // Puts a window on top of the others without giving it the keyboard, also in the middle of a drag.
    lift(hwnd) {
      SetWindowPos(hwnd, -1, 0, 0, 0, 0, 1 | 2 | 16);
      SetWindowPos(hwnd, -2, 0, 0, 0, 0, 1 | 2 | 16);
    },
    minimized: (hwnd) => IsIconic(hwnd),
    // The window that holds the icons on the desktop.
    desktop() {
      let found = 0;
      EnumWindows((hwnd) => {
        if (["Progman", "WorkerW"].includes(readClass(hwnd)) && Number(FindWindowExW(hwnd, 0, "SHELLDLL_DefView", null))) found = hwnd;
        return !found;
      }, 0);
      return Number(found) || null;
    },
    isDesktop: (hwnd) => ["Progman", "WorkerW"].includes(readClass(hwnd)),
    // The whole text in as few groups as possible, so the person's typing cannot get in between.
    async typeAtOnce(text, isStopped = () => false) {
      for (const chunk of String(text).replace(/\r\n/g, "\n").match(/[\s\S]{1,300}/g) || []) {
        if (isStopped()) return;
        const events = [];
        for (let i2 = 0; i2 < chunk.length; i2++) {
          const c = chunk[i2];
          if (c === "\n") events.push(key(13, false), key(13, true));
          else if (c === "	") events.push(key(9, false), key(9, true));
          else events.push(unicode(chunk.charCodeAt(i2), false), unicode(chunk.charCodeAt(i2), true));
        }
        send(events);
        await sleep2(6);
      }
    },
    async typeText(text, isStopped = () => false) {
      for (const chunk of String(text).replace(/\r\n/g, "\n").match(/\n|\t|[^\n\t]{1,24}/g) || []) {
        if (isStopped()) return;
        if (chunk === "\n") send([key(13, false), key(13, true)]);
        else if (chunk === "	") send([key(9, false), key(9, true)]);
        else {
          const events = [];
          for (let i2 = 0; i2 < chunk.length; i2++) events.push(unicode(chunk.charCodeAt(i2), false), unicode(chunk.charCodeAt(i2), true));
          send(events);
        }
        await sleep2(6);
      }
    },
    isKeyDown(vk) {
      return (GetAsyncKeyState(vk) & 32768) !== 0;
    },
    foreground() {
      const hwnd = GetForegroundWindow();
      return hwnd ? describe(hwnd) : null;
    },
    windows() {
      const found = [];
      EnumWindows((hwnd) => {
        if (IsWindowVisible(hwnd)) found.push(hwnd);
        return true;
      }, 0);
      return found.filter((h2) => !isCloaked(h2)).map(describe).filter((w) => w.title && !["TextInputHost", "ShellExperienceHost"].includes(w.process) && w.title !== "Program Manager");
    },
    // The window that would receive a click at this spot.
    windowAt(x2, y) {
      const hwnd = WindowFromPoint({ x: Math.round(x2), y: Math.round(y) });
      return hwnd ? describe(GetAncestor(hwnd, 2) || hwnd) : null;
    },
    rect: (hwnd) => IsIconic(hwnd) ? null : readRect(hwnd),
    // Windows that can be seen, from front to back. seeThrough ones do not reliably hide what is behind them.
    layout() {
      const found = [];
      EnumWindows((hwnd) => {
        if (IsWindowVisible(hwnd) && !IsIconic(hwnd)) found.push(hwnd);
        return true;
      }, 0);
      return found.filter((h2) => !isCloaked(h2)).map((h2) => ({ ...describe(h2), rect: readRect(h2), seeThrough: (GetWindowLongW(h2, -20) & 524320) !== 0 })).filter((w) => w.rect?.width > 0 && w.rect.height > 0);
    },
    // Puts a window back in front of everything if something slid over it. Never takes the keyboard. True if it had to.
    keepInFront(hwnd, except = 0) {
      const me = readRect(hwnd);
      if (!me || !IsWindowVisible(hwnd)) return false;
      let covered = (GetWindowLongW(hwnd, -20) & 8) === 0;
      for (let h2 = GetWindow(hwnd, 3), n = 0; !covered && h2 && n < 300; h2 = GetWindow(h2, 3), n++) {
        if (Number(h2) === except || !IsWindowVisible(h2) || (GetWindowLongW(h2, -20) & 32) !== 0 || isCloaked(h2)) continue;
        const r2 = readRect(h2);
        covered = !!r2 && r2.x < me.x + me.width && r2.x + r2.width > me.x && r2.y < me.y + me.height && r2.y + r2.height > me.y;
      }
      if (covered) SetWindowPos(hwnd, -1, 0, 0, 0, 0, 1 | 2 | 16 | 512);
      return covered;
    },
    raise(hwnd) {
      SetWindowPos(hwnd, -1, 0, 0, 0, 0, 1 | 2 | 16 | 512);
    },
    // Asks a window to close, the same as its X. An app can still ask to save first.
    askToClose(hwnd) {
      PostMessageW(hwnd, 16, 0, 0);
    },
    taskbar() {
      return Number(FindWindowW("Shell_TrayWnd", null)) || null;
    },
    focus(hwnd) {
      if (IsIconic(hwnd)) ShowWindow(hwnd, 9);
      if (SetForegroundWindow(hwnd)) return true;
      send([mouse(0)]);
      if (SetForegroundWindow(hwnd) && Number(GetForegroundWindow()) === Number(hwnd)) return true;
      send([key(18, false), key(18, true)]);
      return SetForegroundWindow(hwnd);
    }
  };
}
module.exports = { createWindowsNative: createWindowsNative2, sleep: sleep2 };
