var { Kept, isSecret } = require('./keep');
var MOST_CHATS = 200;
var MOST_MESSAGES = 80;
var LONGEST = 6e3;
var NEW_AFTER = 20 * 60 * 1e3;
var KEEP_ROLES = /* @__PURE__ */ new Set(["user", "anansi", "problem", "command"]);
var Chats2 = class extends Kept {
  constructor(file, { on = () => true } = {}) {
    super(file, { next: 1, chats: [] });
    this.on = on;
    this.now = null;
    for (const c of this.data.chats) for (const m2 of c.messages) if (["athena", "nana"].includes(m2.role)) m2.role = "anansi";
  }
  // The same pieces that the bar shows. Pieces of one message are put together.
  hear({ role, delta, whole }, at = Date.now()) {
    if (!KEEP_ROLES.has(role) || !delta) {
      this.open = null;
      return;
    }
    if (!this.now || at - this.now.at > NEW_AFTER) {
      if (role !== "user") return;
      this.now = { id: this.data.next++, title: "", at, messages: [] };
    }
    if (whole || this.open?.role !== role) {
      this.open = { role, text: "" };
      this.now.messages.push(this.open);
      if (this.now.messages.length > MOST_MESSAGES) this.now.messages.shift();
    }
    this.open.text = (this.open.text + delta).slice(0, LONGEST);
    this.now.at = at;
    if (whole) this.open = null;
  }
  // The end of an answer. Saved here, not for every piece.
  turn() {
    this.open = null;
    const chat = this.now;
    if (!chat) return;
    const first = chat.messages.find((m2) => m2.role === "user" && m2.text.trim());
    if (!first) return;
    chat.title ||= titleOf(first.text);
    if (!this.on()) return;
    for (const m2 of chat.messages) if (isSecret(m2.text)) m2.text = "(Not kept, because it looked like a password, code or key.)";
    if (!this.data.chats.includes(chat)) this.data.chats.push(chat);
    this.data.chats = this.data.chats.sort((a, b) => b.at - a.at).slice(0, MOST_CHATS);
    this.save();
  }
  // Saves what was changed about chats, if they are kept at all.
  keep() {
    if (this.on()) this.save();
  }
  fresh() {
    this.now = null;
    this.open = null;
  }
  // Goes back to an earlier conversation. New messages are added to it.
  resume(id) {
    const chat = this.data.chats.find((c) => c.id === Number(id));
    if (!chat) return null;
    chat.at = Date.now();
    this.now = chat;
    this.open = null;
    return chat;
  }
  list(search = "") {
    const words = String(search).toLowerCase().split(/\s+/).filter(Boolean);
    return this.data.chats.filter((c) => {
      const all = `${c.title} ${c.messages.map((m2) => m2.text).join(" ")}`.toLowerCase();
      return words.every((w) => all.includes(w));
    }).map(({ id, title: title2, at }) => ({ id, title: title2, at }));
  }
  remove(id) {
    this.data.chats = id === void 0 ? [] : this.data.chats.filter((c) => c.id !== Number(id));
    if (id === void 0 || this.now?.id === Number(id)) this.fresh();
    this.save();
  }
  // The last few messages as words, for an AI that was not there.
  static recap(chat, most = 12) {
    return chat.messages.filter((m2) => m2.role === "user" || m2.role === "anansi").slice(-most).map((m2) => `${m2.role === "user" ? "Person" : "Athena"}: ${m2.text.trim().slice(0, 700)}`);
  }
};
function titleOf(text) {
  const t2 = String(text).replace(/\s+/g, " ").trim().replace(/^(?:(?:hey |ok |okay )?(?:athena|anansi),?\s+|please\s+|(?:can|could|would) you\s+(?:please\s+)?)+/i, "").replace(/[.?!]+$/, "");
  const short = t2.length > 48 ? t2.slice(0, 48).replace(/\s+\S*$/, "") + "\u2026" : t2;
  return short ? short[0].toUpperCase() + short.slice(1) : "Conversation";
}
module.exports = { Chats: Chats2, titleOf };
