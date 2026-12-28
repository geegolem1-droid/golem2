var { Kept, isSecret } = require('./keep');
var MOST = 40;
var MOST_NOTED = 60;
var LONGEST = 240;
var Memory2 = class _Memory extends Kept {
  // base: where everything is kept for good, with put(text) and drop(text).
  constructor(file, base = null) {
    super(file, { next: 1, facts: [] });
    this.base = base;
  }
  get list() {
    return this.data.facts;
  }
  get asked() {
    return this.list.filter((f3) => !f3.noted);
  }
  get noted() {
    return this.list.filter((f3) => f3.noted);
  }
  // What it says in Supermemory.
  static forBase(f3) {
    return f3.noted ? `${f3.text} (From a chat with Athena on ${new Date(f3.at).toISOString().slice(0, 10)}.)` : f3.text;
  }
  add(text, { noted = false, at = Date.now() } = {}) {
    const fact = String(text ?? "").replace(/\s+/g, " ").trim();
    if (!fact) throw new Error("Say what to remember");
    if (isSecret(fact)) throw new Error("Not saved. Athena does not keep passwords, codes, card numbers or keys.");
    if (fact.length > LONGEST) throw new Error(`Keep it under ${LONGEST} characters`);
    const same = this.list.find((f3) => f3.text.toLowerCase() === fact.toLowerCase());
    if (same) return same;
    if (!noted && this.asked.length >= MOST) throw new Error(`Athena already remembers ${MOST} things. Forget one first.`);
    const saved = { id: this.data.next++, text: fact, ...noted ? { noted, at } : {} };
    this.data.facts.push(saved);
    if (noted && this.noted.length > MOST_NOTED) {
      const [oldest] = this.noted;
      this.data.facts = this.list.filter((f3) => f3 !== oldest);
    }
    this.save();
    this.base?.put(_Memory.forBase(saved));
    return saved;
  }
  forget(id) {
    const fact = this.list.find((f3) => f3.id === Number(id));
    if (!fact) throw new Error(`Nothing is remembered under number ${id}. ${this.describe()}`);
    this.data.facts = this.list.filter((f3) => f3 !== fact);
    this.save();
    this.base?.drop(_Memory.forBase(fact));
    return fact;
  }
  describe() {
    return this.list.length ? `Remembered:
${this.list.map((f3) => `${f3.id}. ${f3.text}${f3.noted ? " (noted from a chat)" : ""}`).join("\n")}` : "Nothing is remembered yet.";
  }
};
module.exports = { Memory: Memory2 };
