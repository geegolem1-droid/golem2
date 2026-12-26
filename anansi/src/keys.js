var VK = {
  backspace: 8,
  tab: 9,
  enter: 13,
  return: 13,
  shift: 16,
  ctrl: 17,
  control: 17,
  alt: 18,
  option: 18,
  pause: 19,
  capslock: 20,
  esc: 27,
  escape: 27,
  space: 32,
  pageup: 33,
  pagedown: 34,
  end: 35,
  home: 36,
  left: 37,
  up: 38,
  right: 39,
  down: 40,
  arrowleft: 37,
  arrowup: 38,
  arrowright: 39,
  arrowdown: 40,
  printscreen: 44,
  insert: 45,
  delete: 46,
  del: 46,
  win: 91,
  windows: 91,
  super: 91,
  meta: 91,
  cmd: 91,
  volumemute: 173,
  volumedown: 174,
  volumeup: 175,
  medianext: 176,
  mediaprev: 177,
  mediastop: 178,
  mediaplaypause: 179,
  ";": 186,
  "=": 187,
  plus: 187,
  ",": 188,
  "-": 189,
  minus: 189,
  ".": 190,
  "/": 191,
  "`": 192,
  "[": 219,
  "\\": 220,
  "]": 221,
  "'": 222
};
for (let i2 = 1; i2 <= 24; i2++) VK["f" + i2] = 111 + i2;
for (let c = 48; c <= 57; c++) VK[String.fromCharCode(c)] = c;
for (let c = 65; c <= 90; c++) VK[String.fromCharCode(c).toLowerCase()] = c;
var EXTENDED = /* @__PURE__ */ new Set([33, 34, 35, 36, 37, 38, 39, 40, 44, 45, 46, 91, 173, 174, 175, 176, 177, 178, 179]);
function parseCombo(combo) {
  const text = String(combo).trim().toLowerCase();
  const parts = text === "+" ? ["plus"] : text.replace(/\+\+$/, "+plus").split("+").map((p) => p.trim().replace(/[ _]/g, "") || "space");
  return parts.map((p) => {
    if (!(p in VK)) throw new Error(`Unknown key "${p}" in "${combo}"`);
    return VK[p];
  });
}
module.exports = { VK, EXTENDED, parseCombo };
