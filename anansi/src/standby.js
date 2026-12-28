var { spawn: spawn2 } = require("node:child_process");
var readline = require("node:readline");
var { SAID, SAID_ROUGHLY, ANANSI, GODDESS } = require('./name');
var PHRASE = new RegExp(`(?:^|\\b(?:${SAID_ROUGHLY}|nancy)\\s+)(?:please\\s+)?(?:(?:can|could|will)\\s+you\\s+)?(?:please\\s+)?(?:(?:(?:go|get|switch)\\s+(?:back\\s+)?(?:in\\s?to|to|in|on)|enter|start)\\s+(?:the\\s+)?)?(?:stand\\s?by(?:\\s+mode)?|(?:go\\s+(?:back\\s+)?to\\s+)?sleep|be\\s+quiet|stop\\s+listening)(?:\\s+(?:please|now))*$`);
// "Go to sleep", "standby" and "stop listening" all mean: be quiet until I call you.
function asksForStandby(text) {
  const t = String(text || "").toLowerCase().replace(/[^a-z\s]+/g, " ").replace(/\s+/g, " ").trim().replace(/^(hey|ok|okay)\s+/, "");
  return PHRASE.test(t);
}
// "Athena, stop" while it works or speaks.
var STOPS = new RegExp(`^\\W*(?:(?:hey|ok|okay|no|please|wait)\\W+)*(?:${SAID_ROUGHLY}\\W+)?(?:please\\W+)?(?:stop(?:\\s+(?:it|that|now|there|please|talking|working|everything))*|cancel(?:\\s+(?:it|that|this))?|never\\s?mind|shut up|forget it|abort)\\W*(?:${SAID_ROUGHLY}|please|now)?\\W*$`, "i");
// "Let's talk" opens a conversation, and "that's all" ends one.
var OPENS = /\b(?:let(?:'|\u2019)?s (?:talk|chat|have a (?:talk|chat|conversation))|(?:start|open) a conversation|(?:stay|keep) (?:awake|listening|with me)|stay with me)\b/i;
var ENDS = new RegExp(`^\\W*(?:(?:ok|okay|alright|thanks|thank you|great|cool|no)\\W+)*(?:${SAID_ROUGHLY}\\W+)?(?:that(?:'|\\u2019)?s (?:all|it)(?: for now)?|that is all|we(?:'|\\u2019)?re done|(?:good\\s?)?bye|(?:end|stop) (?:the|this) conversation|talk to you later)\\W*(?:(?:thanks|thank you|bye|${SAID_ROUGHLY})\\W*)*$`, "i");
var opensTalk = (text) => OPENS.test(String(text || ""));
var endsTalk = (text) => ENDS.test(String(text || ""));
var asksToStop = (text) => STOPS.test(String(text || ""));

// ---------- Was the name said? ----------
var CALLED_FIRST = new RegExp(`^\\W*(?:(?:hey|hi|hello|ok|okay|so)\\W+(?:${SAID})\\b|(?:${SAID})\\s*[,!?.])`, "i");
var NAME = new RegExp(`\\b${SAID}\\b`, "i");
// Close to it, for when Windows was fairly sure that it heard the name.
var NEARLY = /^\W*(?:(?:hey|hi|ok|okay)\W+)?(?:(?:(?:an?|and|uh|the)\W+)?(?:t(?:ee|i|e)n+ah?|th(?:ee|i|e)m+(?:e|a)|theno|thinner|thea)|att?[ei]+n+ah?|a[ds][ei]n+a|ath[eiy]\w{0,3}|anth[ei]+n+ah?|(?:(?:an?|and|on|in)\W+)?(?:n[aoe]n[csz]+(?:i|y|e|ie|ee|ey)|anan\w*|anna\W+(?:see|c|z)|fanc(?:y|ie)|yancy))\b/i;
// The old name by its sound, so that "Ananzee", "Unnancy" and "Onansi" count, and "answer", "Nancy" and "and see" do not.
var UNLIKE = /* @__PURE__ */ new Set(["nancy", "nancys", "banana", "bananas", "answer", "answers", "finance", "romance", "ounce", "announce", "announcing", "announced", "anonymous", "analysis", "nonsense", "fancy", "pansy", "essence", "infancy", "instance", "advance", "unanswered", "enhance", "ananas", "anna", "hannah", "nasty", "nursing"]);
function soundOf(word) {
  return word.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "")
    .replace(/^[aeiou]?h?(?=n)/, (v) => v ? "a" : "").replace(/^un|^on|^en/, "an")
    .replace(/(.)\1+/g, "$1").replace(/[csxz]+h?/g, "s").replace(/(?:ie|ee|ey|ea|y|i|e|ih)$/, "i").replace(/[aeou]+/g, "a");
}
// a-n-a-n-s-i, however it was spelled.
var soundsLikeName = (word) => !UNLIKE.has(word.toLowerCase()) && /^anan(?:t|d)?s(?:i)?$/.test(soundOf(word));
function nameIn(text) {
  if (NAME.test(text)) return true;
  const words = String(text).split(/[^\p{L}'-]+/u).filter(Boolean);
  return words.some((w, i) => soundsLikeName(w) || i + 1 < words.length && /^(?:a|an|uh|ah|on|un|anan|ana)$/i.test(w) && !UNLIKE.has((w + words[i + 1]).toLowerCase()) && !UNLIKE.has(words[i + 1].toLowerCase()) && soundsLikeName(w + words[i + 1]));
}
// The same words without the call itself: "Hey Athena, open Chrome" becomes "open Chrome".
function withoutName(text) {
  const isName = (part) => nameIn(part) || NEARLY.test(part);
  const m = /^\W*(?:(?:hey|hi|hello|ok|okay|so|now|um|yo|well|alright|please)\W+)*((?:(?:an?|uh|ah|un|on)[\s-]+)?[\p{L}'-]+)\W*/iu.exec(text);
  let out = m && isName(m[1]) ? text.slice(m[0].length) : text;
  const end = /([\s,]+)((?:(?:an?|uh)\s+)?[\p{L}'-]+)\W*$/iu.exec(out);
  // "Open my grades, Athena" ends with a call. "Who was the goddess Athena" does not.
  if (end && nameIn(end[2]) && (end[1].includes(",") || !/\b(?:goddess|god|of|about|is|was|the|and|or|on|for|in|with|named|called|by|like|to|from|at|as|versus|vs|does|did|word|name)$/i.test(out.slice(0, end.index)))) out = out.slice(0, end.index);
  return out.trim().replace(/^\W+$/, "");
}
// What was written down of the sound that woke Athena. true or false once that is clear, null while more words are coming.
// sure: Windows was fairly certain that it heard the name, so a word that sounds a lot like it will do.
function wasCalled(heard, done = false, sure = false) {
  // Talk about the goddess is not a call, unless the name stands in front with a comma. While more words are coming that is not settled yet.
  if (GODDESS.test(heard) && !CALLED_FIRST.test(heard) && !new RegExp(ANANSI, "i").test(heard)) return done ? false : null;
  if (nameIn(heard)) return true;
  if (sure && NEARLY.test(heard)) return true;
  // The name can also be the last word, so a long sentence is only judged when it is over.
  return done ? false : null;
}
function to16k(sound, rate) {
  if (!sound.length || rate === 16e3) return sound;
  const from = new Int16Array(sound.buffer.slice(sound.byteOffset, sound.byteOffset + (sound.length & ~1)));
  const out = Buffer.alloc(Math.floor(from.length * 16e3 / rate) * 2);
  for (let i2 = 0; i2 < out.length / 2; i2++) {
    const at = i2 * rate / 16e3, k = Math.floor(at), next = from[Math.min(from.length - 1, k + 1)];
    out.writeInt16LE(Math.round(from[k] + (next - from[k]) * (at - k)), i2 * 2);
  }
  return out;
}
// more(): further arguments, asked for every time it starts.
var powershell2 = (script, more = () => []) => () => spawn2("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script, ...more()], { windowsHide: true });
var RETRY_MS = [1500, 5000, 20000, 60000];
var Standby = class {
  // open starts the helper, which keeps running. onWake gets the sound of what was said, how sure Windows is,
  // where in the sentence the name was, and which of its two names it was. onProblem gets a reason in one word.
  constructor({ open, onReady = () => {
  }, onWake, onProblem, retry = RETRY_MS }) {
    Object.assign(this, { open, onReady, onWake, onProblem, retry });
    this.tries = 0;
    this.ready = false;
  }
  get running() {
    return !!(this.child || this.again);
  }
  start() {
    this.stop();
    let child;
    try {
      child = this.open();
    } catch {
      this.onProblem("unavailable");
      return;
    }
    this.child = child;
    let told = false;
    // A microphone can be unplugged and the helper can end. It is started again a few times, with longer pauses.
    const trouble = (why) => {
      if (this.child !== child || told) return;
      told = true;
      this.stop();
      const wait = why === "language" ? void 0 : this.retry[this.tries++];
      if (wait === void 0 || this.tries === 2) this.onProblem(why);
      if (wait !== void 0) {
        this.again = setTimeout(() => {
          this.again = null;
          this.start();
        }, wait);
        this.again.unref?.();
      }
    };
    child.on("error", () => trouble("unavailable"));
    child.on("exit", () => trouble("unavailable"));
    child.stdin?.on("error", () => {
    });
    child.stderr?.on("data", () => {
    });
    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      if (this.child !== child) return;
      let m2;
      try {
        m2 = JSON.parse(line);
      } catch {
        return;
      }
      if (m2.ready) {
        this.ready = true;
        this.tries = 0;
        this.onReady();
      }
      else if (m2.error) trouble(m2.error);
      else if (m2.heard) {
        this.onWake(to16k(Buffer.from(m2.audio || "", "base64"), m2.rate || 16e3), Number(m2.sure) || 0, String(m2.heard), m2.name === "anansi" ? "anansi" : "athena");
      }
    });
  }
  stop() {
    clearTimeout(this.again);
    this.again = null;
    this.ready = false;
    const c = this.child;
    this.child = null;
    c?.kill();
  }
};
module.exports = { Standby, asksForStandby, asksToStop, opensTalk, endsTalk, wasCalled, nameIn, withoutName, to16k, powershell: powershell2 };
