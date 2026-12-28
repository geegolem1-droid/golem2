// Whether Athena is being spoken to. It sleeps until its name is said or its shortcut is pressed, listens while the
// person talks, works or gets an answer, and a little longer for a reply. Then it sleeps again.
// Asleep, nothing that the microphone picks up leaves the computer.
// A conversation is different: the person opens one with a button, the shortcut or "let's talk". It stays open without the name,
// src/meant.js judges every sentence, and it ends when nothing was said to Athena for a few minutes.
var FIRST_MS = 7000; // After only the name.
var REPLY_MS = 8000; // After an answer, for "yes" or "and tomorrow?".
var AT_ONCE_MS = 700; // With follow-ups switched off.
var STAY_MS = 180000; // An open conversation in which nothing is said to Athena.
var LONGEST_MS = 60000; // Talk that Athena has no part in, such as a video, cannot keep it awake for longer.

var Attention = class {
  // talking(): someone is talking now. working(): Athena is thinking, working or speaking. followUp(): the setting. onChange(on, why)
  constructor({ talking = () => false, working = () => false, followUp = () => true, stayMs = () => STAY_MS, onChange = () => {}, now = Date.now }) {
    Object.assign(this, { talking, working, followUp, stayMs, onChange, now });
    this.on = false;
    this.answered = false;
    this.staying = false;
    this.by = '';
  }
  // stay: this opens a conversation.
  call(by, { stay = false } = {}) {
    const was = this.on && this.staying === (this.staying || stay);
    this.staying ||= stay;
    this.on = true;
    this.by = by;
    this.answered = false;
    this.last = this.since = this.now();
    if (!was) this.onChange(true, by);
  }
  // Something happened that is part of this conversation.
  touch() { if (this.on) this.last = this.now(); }
  // Athena gave an answer. From here on it only waits for a reply.
  answer() { if (this.on) { this.answered = true; this.last = this.since = this.now(); } }
  get patience() { return this.staying ? this.stayMs() : !this.answered ? FIRST_MS : this.followUp() ? REPLY_MS : AT_ONCE_MS; }
  tick() {
    if (!this.on) return;
    const now = this.now();
    if (this.working()) { this.last = this.since = now; return; }
    // In a conversation only what was meant for Athena counts, which touch() says. Other talk in the room does not keep it open.
    if (this.talking() && !this.staying) this.last = now;
    if (now - this.last > this.patience || !this.staying && now - this.since > LONGEST_MS) this.sleep('quiet');
  }
  sleep(why = 'told') {
    if (!this.on) return;
    this.on = false;
    this.staying = false;
    this.by = '';
    this.onChange(false, why);
  }
};

// The last seconds from the microphone, in memory only. When the name is recognised a moment after it was said,
// the whole sentence is still here, so nobody has to say it twice.
var PIECE_MS = 100;
var Recent = class {
  constructor(ms = 15000) { this.most = Math.round(ms / PIECE_MS); this.list = []; }
  push(data, level) { this.list.push({ data, level }); if (this.list.length > this.most) this.list.shift(); }
  last(ms) { return this.list.slice(-Math.max(1, Math.ceil(ms / PIECE_MS))).map((p) => p.data); }
  loudest(ms) { return this.list.slice(-Math.ceil(ms / PIECE_MS)).reduce((m, p) => Math.max(m, p.level), 0); }
  clear() { this.list = []; }
};
module.exports = { Attention, Recent, FIRST_MS, REPLY_MS, AT_ONCE_MS, STAY_MS, LONGEST_MS, PIECE_MS };
