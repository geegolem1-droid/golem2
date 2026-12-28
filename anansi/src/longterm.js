var { Kept, isSecret } = require('./keep');
var NAME2 = "Supermemory";
var SPACE2 = "anansi"; // The name of its space from before. Another one would leave behind what is already in there.
var URL_ = process.env.ANANSI_SUPERMEMORY_URL || "https://mcp.supermemory.ai/mcp";
var FRESH = 10 * 60 * 1e3;
var LONGEST = 1400;
var RETRY = 10 * 60 * 1e3;
var GIVE_UP = 3 * 24 * 60 * 60 * 1e3;
var PAGES = 10;
var body = (text) => text.replace(/^\[From .*\]\n/, "");
var LongTerm2 = class extends Kept {
  // onChange() is called when something arrived in Supermemory, or did not.
  constructor(connections2, file, onChange = () => {
  }) {
    super(file, { docs: {}, out: [], gone: [] });
    const renamed = (text) => text.replace(/for (?:Anansi|Nana),/g, "for Athena,").replace(/chat with (?:Anansi|Nana) on/g, "chat with Athena on");
    this.space = this.data.space ||= Object.keys(this.data.docs).length || this.data.gone.length ? "athena" : SPACE2;
    this.data.docs = Object.fromEntries(Object.entries(this.data.docs).map(([text, doc]) => [renamed(text), doc]));
    this.data.out = this.data.out.map(renamed);
    Object.assign(this, { connections: connections2, onChange, profile: "", general: "", readAt: 0, waitUntil: 0, problem: "" });
  }
  // It counts as Supermemory by its address, however the person named it.
  get app() {
    return this.connections.list.find((c) => {
      try {
        return c.url === URL_ || new URL(c.url).hostname.endsWith("supermemory.ai");
      } catch {
        return false;
      }
    }) || null;
  }
  connect() {
    return this.app ? this.connections.describe() : this.connections.add({ name: NAME2, url: URL_ });
  }
  async call(tool, args = {}) {
    const { app: app2 } = this;
    if (!app2) throw new Error("Supermemory is not connected. The person can connect it in Settings.");
    return body(await this.connections.use(app2.name, tool, args, { agreed: true }));
  }
  // What it knows about the person in general. Read in the background, so nothing waits for it.
  async refresh(now = Date.now()) {
    if (!this.app) {
      this.profile = "";
      this.general = "";
      return;
    }
    if (now - this.readAt < FRESH) return;
    this.readAt = now;
    const read = async (args) => {
      const text = await this.call("get_profile", args);
      return /^No profile facts/.test(text) ? "" : text.slice(0, LONGEST);
    };
    const [own, general] = await Promise.allSettled([read({ namespace: this.space }), read({})]);
    if (own.status === "fulfilled") this.profile = own.value;
    if (general.status === "fulfilled") this.general = general.value === this.profile ? "" : general.value;
    if (own.status === "rejected" && general.status === "rejected") this.readAt = now - FRESH + 6e4;
  }
  // Athena's own base first, then what the person's other AI apps know.
  async search(query) {
    const q = String(query || "").slice(0, 1e3);
    const [own, general] = await Promise.allSettled([
      // Only memories: a text that was forgotten can still be there as a document.
      this.call("search_memory", { query: q, limit: 8, namespace: this.space, searchMode: "memories" }),
      this.call("search_memory", { query: q, limit: 8 })
    ]);
    if (own.status === "rejected" && general.status === "rejected") throw own.reason;
    return [["Athena's own base", own], ["From the person's other AI apps", general]].filter(([, r2]) => r2.status === "fulfilled").map(([title2, r2]) => `${title2}
${r2.value}`).join("\n\n");
  }
  has(text) {
    return !!this.data.docs[text];
  }
  // Saving and forgetting are written down first, so nothing is lost when the internet or the computer goes off.
  put(text) {
    if (!text || isSecret(text) || this.has(text) || this.data.out.includes(text)) return;
    this.data.out.push(text);
    this.save();
    this.flush();
  }
  drop(text) {
    this.data.out = this.data.out.filter((t2) => t2 !== text);
    if (this.has(text)) {
      this.data.gone.push({ doc: this.data.docs[text], since: Date.now(), next: 0 });
      delete this.data.docs[text];
    }
    this.save();
    this.flush();
  }
  async flush(now = Date.now()) {
    if (this.busy || !this.app || now < this.waitUntil) return;
    this.busy = true;
    const before = this.problem;
    let changed = false;
    try {
      while (this.data.out.length) {
        const [text] = this.data.out;
        const answer = await this.call("add_memory", { content: text, namespace: this.space });
        const doc = answer.match(/\(ID: ([^,)\s]+)/)?.[1];
        if (!doc) throw new Error(answer.slice(0, 200));
        if (this.data.out[0] === text) {
          this.data.out.shift();
          this.data.docs[text] = doc;
        } else this.data.gone.push({ doc, since: now, next: 0 });
        this.save();
        this.readAt = 0;
        changed = true;
      }
      for (const g of this.data.gone.filter((x2) => x2.next <= now)) {
        if (await this.erase(g.doc) || now - g.since > GIVE_UP) this.data.gone = this.data.gone.filter((x2) => x2 !== g);
        else g.next = now + RETRY;
        this.save();
        this.readAt = 0;
      }
      this.problem = "";
    } catch (e2) {
      this.problem = String(e2.message).slice(0, 200);
      this.waitUntil = now + RETRY;
    } finally {
      this.busy = false;
    }
    if (changed || this.problem !== before) this.onChange();
  }
  // Forgets the memories that came from one text, and only from that one.
  async erase(doc) {
    const ids = [];
    for (let page = 1; page <= PAGES; page++) {
      const text = await this.call("list_memories", { namespace: this.space, page, limit: 10 });
      for (const [, id, sources] of text.matchAll(/^- \[([^\]\n]+)\][^\n]*\n[^\n]*\n +Source documents: ([^\n]+)$/gm)) {
        if (sources.trim() === doc) ids.push(id);
      }
      if (page >= Number(text.match(/page \d+ of (\d+)/)?.[1] || 1)) break;
    }
    if (ids.length) await this.call("forget_memory", { ids, namespace: this.space });
    return ids.length > 0;
  }
};
module.exports = { LongTerm: LongTerm2, SPACE: SPACE2 };
