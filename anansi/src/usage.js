var fs3 = require("node:fs");
var path2 = require("node:path");
var KEEP_DAYS = 31;
var day = (d = /* @__PURE__ */ new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
var Usage2 = class {
  constructor(file) {
    this.file = file;
    this.days = {};
    try {
      this.days = JSON.parse(fs3.readFileSync(file, "utf8"));
    } catch {
    }
  }
  today() {
    return this.days[day()] ||= { requests: 0, free: 0, ai: {} };
  }
  // A request that was handled on this computer, without any AI.
  free() {
    this.today().requests++;
    this.today().free++;
    this.save();
  }
  request() {
    this.today().requests++;
    this.save();
  }
  add(engine2, { input = 0, output = 0, cached = 0 }) {
    const e2 = this.today().ai[engine2] ||= { calls: 0, input: 0, output: 0, cached: 0 };
    e2.calls++;
    e2.input += input;
    e2.output += output;
    e2.cached += cached;
    this.save();
  }
  // Searches with the person's own search keys.
  searched(service, credits) {
    const w = (this.today().web ||= {})[service] ||= { searches: 0, credits: 0 };
    w.searches++;
    w.credits += credits;
    this.save();
  }
  save() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.days = Object.fromEntries(Object.entries(this.days).sort().slice(-KEEP_DAYS));
      try {
        fs3.writeFileSync(this.file, JSON.stringify(this.days));
      } catch {
      }
    }, 500);
    this.timer.unref?.();
  }
  describe() {
    const t2 = this.today();
    return { web: Object.entries(t2.web || {}).map(([service, w]) => ({ service, ...w })), requests: t2.requests, free: t2.free, ai: Object.entries(t2.ai).map(([engine2, e2]) => ({ engine: engine2, ...e2 })) };
  }
};
module.exports = { Usage: Usage2, day };
