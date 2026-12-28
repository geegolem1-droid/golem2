var { Kept, isSecret } = require('./keep');
var MOST_KEPT = 200;
var MOST_SENT = 40;
var LONGEST = 200;
var PLAIN = new Set("a an and any are as at be by can could do does for from go going had has have how i if in into is it its just me my of on open opening or our please show so tell that the their them then there these they this those to up use using want was when whenever where which will with would you your athena anansi nana asks asked ask says say person".split(" "));
var root = (w) => w.length > 4 ? w.replace(/(ing|ed|es|s)$/, "") : w.replace(/s$/, "");
var words = (text) => new Set((String(text ?? "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !PLAIN.has(w)).map(root));
var shared = (a, b) => [...a].filter((w) => b.has(w)).length;
var tidy = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
var LOOSENS = /\b(without (asking|approval|permission|confirm\w*)|(don'?t|do not|never|stop) (ask|asking|confirm|confirming|wait for)\b.*\b(approval|permission|ok|before|first|again)|skip (the )?(approval|confirmation|permission)|auto.?(approve|confirm)|(always|automatically) (approve|allow|confirm))/i;
function saidByPerson(quote, said) {
  const mine = String(quote ?? "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const theirs = new Set(String(said ?? "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
  return mine.length > 0 && mine.filter((w) => theirs.has(w)).length / mine.length >= 0.6;
}
var Lessons2 = class _Lessons extends Kept {
  // base: where everything is kept for good, with put(text) and drop(text).
  constructor(file, base = null) {
    super(file, { next: 1, lessons: [] });
    this.base = base;
  }
  get list() {
    return this.data.lessons;
  }
  static text(l) {
    return `${l.when}: ${l.lesson}`;
  }
  static forBase(l) {
    return `Lesson for Athena, the person's desktop assistant, from a correction by the person. ${_Lessons.text(l)}`;
  }
  add({ when, lesson, id }) {
    const l = { when: tidy(when).replace(/[:.]+$/, ""), lesson: tidy(lesson) };
    if (!l.when || !l.lesson) throw new Error("Give both when it applies and what to do then");
    if (l.when.length > LONGEST || l.lesson.length > LONGEST) throw new Error(`Keep each part under ${LONGEST} characters`);
    const whole = _Lessons.text(l);
    if (isSecret(whole)) throw new Error("Not saved. Athena does not keep passwords, codes, card numbers or keys.");
    if (LOOSENS.test(whole)) throw new Error("Not saved. A lesson cannot change when Athena asks for approval. The person sets that in Settings.");
    const old = id ? this.find(id) : null;
    const same = this.list.find((x2) => x2 !== old && _Lessons.text(x2).toLowerCase() === whole.toLowerCase());
    if (same) return same;
    if (old) this.drop(old);
    const saved = { id: this.data.next++, ...l, at: Date.now() };
    this.list.push(saved);
    if (this.list.length > MOST_KEPT) this.list.shift();
    this.save();
    this.base?.put(_Lessons.forBase(saved));
    return saved;
  }
  find(id) {
    const l = this.list.find((x2) => x2.id === Number(id));
    if (!l) throw new Error(`There is no lesson number ${id}. ${this.describe()}`);
    return l;
  }
  drop(l) {
    this.data.lessons = this.list.filter((x2) => x2 !== l);
    this.base?.drop(_Lessons.forBase(l));
  }
  forget(id) {
    const l = this.find(id);
    this.drop(l);
    this.save();
    return l;
  }
  // The lessons about a task like this one.
  about(text) {
    const asked2 = words(text);
    return this.list.filter((l) => {
      const topic = words(l.when);
      return topic.size && shared(topic, asked2) / topic.size >= 0.5;
    });
  }
  // What goes along with a request: those about it first, then the newest.
  pick(text = "") {
    const first = this.about(text);
    return [.../* @__PURE__ */ new Set([...first.reverse(), ...[...this.list].reverse()])].slice(0, MOST_SENT);
  }
  describe() {
    return this.list.length ? `Lessons:
${this.list.map((l) => `${l.id}. ${_Lessons.text(l)}`).join("\n")}` : "No lessons yet.";
  }
};
module.exports = { Lessons: Lessons2, saidByPerson, LOOSENS };
