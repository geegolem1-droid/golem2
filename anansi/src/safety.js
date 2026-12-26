var RISKY_LABEL = /\b(send|reply all|post|publish|tweet|share|submit|turn in|hand in|delete|remove|erase|discard|empty (the )?recycle|format|uninstall|reset|buy|purchase|pay|order|checkout|check out|subscribe|donate|transfer|withdraw|confirm|authorize|authorise|approve|accept|agree|sign out|log ?out|shut ?down|restart|install|don.?t save|overwrite|replace)\b/i;
var MESSAGING = /^(discord|slack|whatsapp|whatsapp\.root|telegram|signal|teams|ms-teams|outlook|olk|messenger|zoom|skype|thunderbird)$/i;
var MESSAGING_TITLE = /\b(gmail|outlook|discord|slack|whatsapp|messenger|instagram|telegram|teams|messages|twitter|reddit)\b| \/ x\b/i;
var TERMINAL = /^(cmd|powershell|pwsh|windowsterminal|openconsole|conhost|wsl|ubuntu|bash|mintty|wt)$/i;
var RUN_DIALOG = /^run$/i;
var isMessaging = (win) => !!win && (MESSAGING.test(win.process) || MESSAGING_TITLE.test(win.title));
var isTerminal2 = (win) => !!win && (TERMINAL.test(win.process) || /^explorer$/i.test(win.process) && RUN_DIALOG.test(win.title));
function riskOfLabel(names) {
  for (const n of [].concat(names || [])) {
    const text = String(n || "").trim();
    if (/^(done|edit|move to (athena|golem)): /i.test(text)) continue;
    if (text && text.length <= 60 && RISKY_LABEL.test(text)) return text;
  }
  return null;
}
function riskOfKeys(combo, win) {
  const k = String(combo).toLowerCase().replace(/\s/g, "").replace("control", "ctrl").replace("return", "enter").replace(/\bdel\b/, "delete");
  if (/(^|\+)enter$/.test(k)) {
    if (isTerminal2(win)) return "run a command";
    if (isMessaging(win)) return "press Enter here, which may send a message";
    if (k === "ctrl+enter") return "press Ctrl+Enter, which often sends or submits";
  }
  if (k === "shift+delete") return "permanently delete the selection";
  if (k === "delete" && win && /^explorer$/i.test(win.process)) return "delete the selected files";
  if (k === "alt+f4" && win && /^explorer$/i.test(win.process)) return "open the shut down menu";
  return null;
}
function riskOfTyping(text, pressEnter, win) {
  const hasEnter = pressEnter || /\n/.test(text);
  if (!hasEnter) return null;
  if (isTerminal2(win)) return `run a command: ${String(text).slice(0, 160)}`;
  if (isMessaging(win)) return `send a message: ${String(text).slice(0, 160)}`;
  return null;
}
module.exports = { riskOfLabel, riskOfKeys, riskOfTyping, isMessaging, isTerminal: isTerminal2 };
