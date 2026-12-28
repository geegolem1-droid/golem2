var fs3 = require("node:fs");
var path2 = require("node:path");
var DEFAULTS = {
  engine: "gemini",
  models: { "gemini-live": "gemini-live-1", gemini: "gemini-4-hydrogen", groq: "qwen/qwen3.8-27b" },
  provider: "gemini",
  searchFirst: "context",
  thinking: "MEDIUM",
  switchModels: true,
  voiceBy: "gemini-live",
  hotkey: "Control+Shift+Space",
  speed: "balanced",
  approvals: "risky",
  watching: true,
  voiceReplies: true,
  terminal: true,
  ownMouse: true,
  liveGlass: true,
  alwaysListen: true,
  followUp: true,
  conversation: "button",
  conversationMinutes: "3",
  judge: true,
  askMemory: true,
  nameLow: 0.2,
  nameSure: 0.6,
  athenaLow: 0.2,
  athenaSure: 0.6,
  smallModel: false,
  dictateKeys: "off",
  dictateStyle: "light",
  dictionary: [],
  voiceName: "",
  micId: "",
  place: "",
  keepHistory: true,
  learnFromChats: true,
  connections: [],
  requestLimit: "200000",
  customInstructions: "",
  editsPage: "",
  privateApps: ["1Password", "Bitwarden", "KeePass", "LastPass", "Dashlane", "InPrivate", "Incognito"],
  startWithWindows: false,
  scripts: [],
  keys: {}
};
var Store = class {
  // crypt encrypts API keys with the Windows account, so the settings file alone is useless to anyone else.
  constructor(file, crypt) {
    this.file = file;
    this.crypt = crypt;
    this.data = {};
    try {
      this.data = JSON.parse(fs3.readFileSync(file, "utf8"));
    } catch (e2) {
      if (e2.code !== "ENOENT") this.damaged = true;
    }
  }
  get(name) {
    const value = this.data[name];
    const fallback = DEFAULTS[name];
    if (name === "provider") return value === "groq" ? value : fallback;
    if (name === "engine") return ["gemini", "gemini-live"].includes(value) ? value : fallback;
    if (name === "models") return Object.fromEntries(Object.keys(fallback).map((k) => [k, value?.[k] || fallback[k]]));
    return value === void 0 ? fallback : value;
  }
  set(name, value) {
    this.data[name] = value;
    fs3.mkdirSync(path2.dirname(this.file), { recursive: true });
    const tmp = this.file + ".tmp";
    fs3.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs3.renameSync(tmp, this.file);
  }
  getKey(provider) {
    const saved = this.get("keys")[provider];
    if (!saved) return "";
    try {
      return this.crypt.decrypt(saved);
    } catch {
      return "";
    }
  }
  setKey(provider, value) {
    const keys = { ...this.get("keys") };
    if (value) keys[provider] = this.crypt.encrypt(value.trim());
    else delete keys[provider];
    this.set("keys", keys);
  }
};
module.exports = { Store, DEFAULTS };
