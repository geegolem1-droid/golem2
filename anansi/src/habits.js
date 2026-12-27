var fs3 = require("node:fs");
var NAVIGATION = /^(?:please\s+)?(?:open|go to|go|show me|show|switch to|take me to|navigate to|bring up|pull up)\b/i;
var CHANGES = /\b(latest|newest|recent|last|next|previous|first|second|third|today|tomorrow|tonight|this|that|these|those|it|them|new|unread|current|now|random|another|other|same|if|when|unless|every|all|send|reply|submit|post|buy|pay|order|delete|remove|sign|log|turn in)\b/i;
var STEPS = /* @__PURE__ */ new Set(["click_control", "open_app", "open_url", "open_tab", "switch_window"]);
var MOST_STEPS = 8;
var MOST_KEPT = 200;
var key = (text) => String(text).toLowerCase().replace(/^(please|anansi,?|hey anansi,?)\s+/i, "").replace(/[^\p{L}\p{N}.:/ -]+/gu, " ").replace(/\s+/g, " ").trim();
var Habits2 = class _Habits {
  constructor(file) {
    this.file = file;
    this.known = {};
    try {
      this.known = JSON.parse(fs3.readFileSync(file, "utf8"));
    } catch {
    }
  }
  static fits(text) {
    return text.length <= 80 && NAVIGATION.test(key(text)) && !CHANGES.test(text);
  }
  // The steps to repeat, or null.
  recall(text) {
    if (!_Habits.fits(text)) return null;
    const h2 = this.known[key(text)];
    return h2 && h2.times >= 2 ? h2.steps : null;
  }
  // steps: [{ tool, args, ok, name }] in the order they ran. name is what a numbered button was called.
  learn(text, steps) {
    if (!_Habits.fits(text) || !steps.length || steps.length > MOST_STEPS) return;
    const clean2 = [];
    for (const { tool, args = {}, ok, name } of steps) {
      if (["look", "read_window", "list_controls", "list_windows", "zoom"].includes(tool)) continue;
      if (!ok || !STEPS.has(tool) || args.risky || args.window) return;
      if (tool === "click_control") {
        const called = name || args.name;
        if (!called || args.button && args.button !== "left" || args.count > 1) return;
        clean2.push({ tool, args: { name: called, ...args.type ? { type: args.type } : {}, patience: 6 } });
      } else clean2.push({ tool, args });
    }
    if (!clean2.length) return;
    const id = key(text);
    const old = this.known[id];
    const same = old && JSON.stringify(old.steps) === JSON.stringify(clean2);
    this.known[id] = { steps: clean2, times: same ? old.times + 1 : 1, at: Date.now() };
    const all = Object.entries(this.known);
    if (all.length > MOST_KEPT) this.known = Object.fromEntries(all.sort((a, b) => b[1].at - a[1].at).slice(0, MOST_KEPT));
    this.save();
  }
  forget(text) {
    if (text === void 0) this.known = {};
    else delete this.known[key(text)];
    this.save();
  }
  count() {
    return Object.values(this.known).filter((h2) => h2.times >= 2).length;
  }
  save() {
    try {
      fs3.writeFileSync(this.file, JSON.stringify(this.known));
    } catch {
    }
  }
};
module.exports = { Habits: Habits2 };
