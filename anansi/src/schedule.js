var { Kept } = require('./keep');
var { withoutSecrets } = require('./chat');
// Reminders, which only tell the person, and scheduled prompts, which Athena carries out by itself at a time.
var REPEATS = ["once", "daily", "weekdays", "weekly", "days", "minutes"];
var MISSED = ["ask", "run", "skip"]; // What to do with a prompt whose time passed while the computer was off, asleep or locked.
var DAY_NAMES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
var SHORT_EVERY = 60; // Prompts that repeat faster than this stop by themselves after a day, so a forgotten one does not use up the AI.
var FAILS = 3;
var MOST = 100;
var DAY = 24 * 60 * 60 * 1e3;
var LATE = 10 * 60 * 1e3;
function readTime(when) {
  const m2 = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)/.exec(String(when || ""));
  if (!m2) throw new Error("Give the time as YYYY-MM-DDTHH:MM, on the person's own clock");
  const at = new Date(+m2[1], m2[2] - 1, +m2[3], +m2[4], +m2[5]);
  if (at.getMonth() !== m2[2] - 1 || at.getDate() !== +m2[3] || at.getHours() > 23 || +m2[5] > 59) throw new Error("That date does not exist");
  return at.getTime();
}
// days: numbers from 0, Sunday. every: minutes.
function nextTime(at, repeat, now = Date.now(), { days, every } = {}) {
  if (repeat === "once") return at > now ? at : null;
  if (repeat === "minutes") {
    const step = Math.max(1, Number(every) || 60) * 6e4;
    return at > now ? at : at + Math.ceil((now - at + 1) / step) * step;
  }
  const d = new Date(at);
  const off = () => repeat === "weekdays" ? d.getDay() === 0 || d.getDay() === 6 : repeat === "days" && days?.length ? !days.includes(d.getDay()) : false;
  while (d.getTime() <= now || off()) d.setDate(d.getDate() + (repeat === "weekly" ? 7 : 1));
  return d.getTime();
}
// "mon, wed" or [1, 3] or ["Monday"] as numbers, in order.
function readDays(days) {
  const list = (Array.isArray(days) ? days : String(days ?? "").split(/[^a-z0-9]+/i)).filter((d) => d !== "").map((d) => Number.isInteger(Number(d)) ? Number(d) : DAY_NAMES.indexOf(String(d).trim().toLowerCase().slice(0, 3)));
  if (!list.length || list.some((d) => !(d >= 0 && d <= 6))) throw new Error("Give the days in days, such as mon, wed");
  return [...new Set(list)].sort();
}
var show = (at) => new Date(at).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
var often = (i) => i.repeat === "days" ? `every ${i.days.map((d) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d]).join(", ")}` : i.repeat === "minutes" ? i.every % 60 ? `every ${i.every} minutes` : i.every === 60 ? "every hour" : `every ${i.every / 60} hours` : { once: "once", daily: "every day", weekdays: "every weekday", weekly: "every week" }[i.repeat];
var Schedule2 = class extends Kept {
  // onDue gets { id, text, job, late, ... }. hold(): true while a prompt has to wait, such as behind the lock screen. onChange() after every change.
  constructor(file, onDue = () => {
  }, { hold = () => false, onChange = () => {
  } } = {}) {
    super(file, { next: 1, items: [] });
    Object.assign(this, { onDue, hold, onChange });
    for (const i2 of this.list) if (i2.running) delete i2.running; // It was cut off by a restart.
  }
  save() {
    super.save();
    this.onChange?.();
  }
  get list() {
    return this.data.items;
  }
  get prompts() {
    return this.list.filter((i2) => i2.job);
  }
  find(id) {
    const item = this.list.find((i2) => i2.id === Number(id));
    if (!item) throw new Error(`There is no reminder or scheduled prompt ${id}. ${this.describe()}`);
    return item;
  }
  timeOf({ when, in_minutes: minutes }, repeat, now, how = {}) {
    const soon = minutes !== void 0 && minutes !== null && minutes !== "";
    // Every so many minutes needs no first time.
    if (!soon && !when && repeat === "minutes") return now + how.every * 6e4;
    const at = soon ? now + Math.max(0.05, Number(minutes)) * 6e4 : readTime(when);
    if (!Number.isFinite(at)) throw new Error("in_minutes has to be a number");
    const next = nextTime(at, repeat, now, how);
    if (!next) throw new Error(`That time has already passed. It is now ${show(now)}.`);
    if (next > now + 2 * 366 * DAY) throw new Error("That is more than two years away");
    return next;
  }
  // The parts of a repeat that belong together, checked.
  repeatOf({ repeat = "once", days, every_minutes: every, for_hours: hours }, now) {
    if (!REPEATS.includes(repeat)) throw new Error(`repeat must be one of: ${REPEATS.join(", ")}`);
    const how = { repeat };
    if (repeat === "days") how.days = readDays(days);
    if (repeat === "minutes") {
      how.every = Math.round(Number(every));
      if (!(how.every >= 5 && how.every <= 1440)) throw new Error("every_minutes has to be from 5 to 1440");
    }
    const wanted = Number(hours);
    if (repeat !== "once" && wanted > 0) how.until = now + Math.min(wanted, 8784) * 36e5;
    else if (repeat === "minutes" && how.every < SHORT_EVERY) how.until = now + DAY;
    return how;
  }
  words(text) {
    const words = String(text ?? "").trim().slice(0, 2e3);
    if (!words) throw new Error("Say what it is about");
    if (withoutSecrets(words).found) throw new Error("Leave passwords, codes and card numbers out of it");
    return words;
  }
  add({ text, job = false, missed, aloud, send, ...rest }, now = Date.now()) {
    const words = this.words(text);
    if (this.list.length >= MOST) throw new Error(`There are already ${MOST} of these. Delete some first.`);
    const how = this.repeatOf(rest, now);
    const item = { id: this.data.next++, text: words, at: this.timeOf(rest, how.repeat, now, how), ...how, job: !!job, paused: false };
    if (job) Object.assign(item, { missed: MISSED.includes(missed) ? missed : "ask", aloud: !!aloud, send: !!send, runs: 0 });
    this.data.items.push(item);
    this.save();
    return item;
  }
  change(id, { text, missed, aloud, send, ...rest }, now = Date.now()) {
    const item = this.find(id);
    const told = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== void 0 && v !== null && v !== ""));
    const anew = told.repeat || told.days || told.every_minutes || told.for_hours;
    const how = anew ? this.repeatOf({ repeat: told.days ? "days" : told.every_minutes ? "minutes" : item.repeat, days: item.days, every_minutes: item.every, ...told }, now) : { repeat: item.repeat, days: item.days, every: item.every, until: item.until };
    const at = told.when || told.in_minutes ? this.timeOf(told, how.repeat, now, how) : how.repeat === "minutes" && item.repeat !== "minutes" ? now + how.every * 6e4 : nextTime(item.at, how.repeat, now, how) ?? item.at;
    const words = text ? this.words(text) : item.text;
    for (const k of ["days", "every", "until"]) delete item[k];
    for (const [k, v] of Object.entries(how)) if (v !== void 0) item[k] = v;
    Object.assign(item, { at, text: words });
    if (item.why && told.when) {
      item.paused = false;
      item.fails = 0;
      delete item.why;
    }
    if (item.job) {
      if (MISSED.includes(missed)) item.missed = missed;
      if (aloud !== void 0) item.aloud = !!aloud;
      if (send !== void 0) item.send = !!send;
    }
    this.save();
    return item;
  }
  pause(id, on, now = Date.now()) {
    const item = this.find(id);
    if (!on) {
      const next = nextTime(item.at, item.repeat, now, item);
      if (!next) throw new Error("Its time has passed. Change the time instead.");
      item.at = next;
      if (item.until && item.until <= next) item.until = Math.max(next, now) + DAY;
      item.fails = 0;
      delete item.why;
    }
    item.paused = !!on;
    this.save();
    return item;
  }
  cancel(id) {
    const item = this.find(id);
    this.data.items = this.list.filter((i2) => i2 !== item);
    this.save();
    return item;
  }
  // Called every few seconds.
  tick(now = Date.now()) {
    const wait = this.hold();
    const due2 = this.list.filter((i2) => !i2.paused && i2.at <= now && !(i2.job && wait));
    if (!due2.length) return;
    const told = [];
    for (const i2 of due2) {
      const late = now - i2.at > LATE;
      const over = i2.until && i2.at > i2.until;
      const item = { id: i2.id, text: i2.text, job: i2.job, at: i2.at, late, repeat: i2.repeat, missed: i2.missed || "ask", aloud: !!i2.aloud, send: !!i2.send };
      const next = nextTime(i2.at, i2.repeat, now, i2);
      if (next) i2.at = next;
      if (over || i2.until && next && next > i2.until) Object.assign(i2, { paused: true, why: "its time is up" });
      if (over) continue;
      // One that comes back within the day has a next turn soon, so a missed turn is not worth a card.
      if (i2.job && late && (item.missed === "skip" || i2.repeat === "minutes" && item.missed === "ask")) i2.last = { at: item.at, how: "missed" };
      else told.push(item);
      // A missed one stays in the list until the person runs or deletes it.
      if (!next && i2.job && late && item.missed === "ask") Object.assign(i2, { paused: true, why: "the computer was off, asleep or locked at that time" });
      else if (!next) i2.over = true;
    }
    this.data.items = this.list.filter((i2) => !i2.over);
    this.save();
    for (const t2 of told) this.onDue(t2);
  }
  // The person pressed "Do it now" or "Run now". One that had its only turn leaves the list.
  take(id, now = Date.now()) {
    const i2 = this.find(id);
    if (i2.repeat === "once" && i2.at <= now) this.cancel(id);
    return { id: i2.id, text: i2.text, job: true, at: Date.now(), late: false, repeat: i2.repeat, missed: i2.missed, aloud: !!i2.aloud, send: !!i2.send };
  }
  // What came of a prompt. After three failures in a row it stops by itself.
  ran(id, { ok, text = "", stopped = false }, now = Date.now()) {
    const item = this.list.find((i2) => i2.id === Number(id));
    if (!item) return null;
    item.runs = (item.runs || 0) + 1;
    const said = String(text).replace(/\s+/g, " ").trim().slice(0, 240);
    item.last = { at: now, how: stopped ? "stopped" : ok ? "done" : "failed", text: withoutSecrets(said).text };
    item.fails = ok || stopped ? 0 : (item.fails || 0) + 1;
    if (item.fails >= FAILS) Object.assign(item, { paused: true, why: `it did not work ${FAILS} times in a row` });
    this.save();
    return item;
  }
  line(i2) {
    return `${i2.id}. ${show(i2.at)}${i2.repeat === "once" ? "" : `, ${often(i2)}`}${i2.until ? `, until ${show(i2.until)}` : ""}${i2.paused ? `, paused${i2.why ? ` because ${i2.why}` : ""}` : ""}${i2.job ? ", scheduled prompt that Athena carries out" : ""}: ${i2.text}`;
  }
  describe() {
    if (!this.list.length) return "There are no reminders or scheduled prompts.";
    return this.list.slice().sort((a, b) => a.at - b.at).map((i2) => this.line(i2)).join("\n");
  }
};
module.exports = { Schedule: Schedule2, nextTime, readTime, readDays, show, often, REPEATS, MISSED };
