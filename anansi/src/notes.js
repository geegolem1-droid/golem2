var fs3 = require("node:fs");
var path2 = require("node:path");
var MAX_TEXT = 6e3;
var MAX_NOTES = 40;
var Notes2 = class {
  constructor(file, onChange = () => {
  }) {
    this.file = file;
    this.onChange = onChange;
    this.data = { next: 1, hidden: false, notes: [], removed: [] };
    try {
      this.data = { ...this.data, ...JSON.parse(fs3.readFileSync(file, "utf8")) };
    } catch (e2) {
      if (e2.code !== "ENOENT") try {
        fs3.renameSync(file, file + ".damaged");
      } catch {
      }
    }
  }
  get list() {
    return this.data.notes;
  }
  get hidden() {
    return this.data.hidden;
  }
  save(tell = true) {
    fs3.mkdirSync(path2.dirname(this.file), { recursive: true });
    fs3.writeFileSync(this.file + ".tmp", JSON.stringify(this.data, null, 2));
    fs3.renameSync(this.file + ".tmp", this.file);
    if (tell) this.onChange();
  }
  find(id) {
    const { notes: notes2 } = this.data;
    if (id === void 0 || id === null || id === "") {
      if (notes2.length === 1) return notes2[0];
      throw new Error(notes2.length ? `Say which note. ${this.describe()}` : "There are no notes on the screen.");
    }
    const note = notes2.find((n) => n.id === Number(id));
    if (!note) throw new Error(`There is no note ${id}. ${this.describe()}`);
    return note;
  }
  // place: { display, x, y } with x and y as a share of that display. Without x and y, the screen finds a free spot.
  add(text, place = {}) {
    const words = String(text ?? "").trim();
    if (!words) throw new Error("The note needs some text");
    if (this.data.notes.length >= MAX_NOTES) throw new Error(`There are already ${MAX_NOTES} notes. Remove some first.`);
    const note = { id: this.data.next++, text: words.slice(0, MAX_TEXT), ...place };
    this.data.notes.push(note);
    this.data.hidden = false;
    this.save();
    return note;
  }
  write(id, text, append = false) {
    const note = this.find(id);
    const words = String(text ?? "").trim();
    if (!words) throw new Error("Give the text to write");
    const full = append && note.text ? `${note.text}
${words}` : words;
    if (full.length > MAX_TEXT) throw new Error("That note is full. Start a new one.");
    note.text = full;
    this.data.hidden = false;
    this.save();
    return note;
  }
  // Changes the person made with the mouse and keyboard.
  edit(id, change, tell = false) {
    const note = this.data.notes.find((n) => n.id === Number(id));
    if (!note) return;
    if (typeof change.text === "string") note.text = change.text.slice(0, MAX_TEXT);
    for (const k of ["x", "y"]) if (Number.isFinite(change[k])) note[k] = Math.min(1, Math.max(0, change[k]));
    if (change.display) note.display = change.display;
    this.save(tell);
  }
  remove(id) {
    const note = this.find(id);
    this.data.notes = this.data.notes.filter((n) => n !== note);
    this.data.removed = [...this.data.removed, note].slice(-20);
    this.save();
    return note;
  }
  restore() {
    const note = this.data.removed.pop();
    if (!note) throw new Error("No removed notes are left to bring back.");
    this.data.notes.push(note);
    this.data.hidden = false;
    this.save();
    return note;
  }
  show(on) {
    this.data.hidden = !on;
    this.save();
  }
  describe() {
    if (!this.data.notes.length) return "There are no notes on the screen.";
    return `Notes${this.data.hidden ? " (hidden right now)" : ""}:
${this.data.notes.map((n) => `Note ${n.id}: ${n.text || "(empty)"}`).join("\n")}`;
  }
};
module.exports = { Notes: Notes2 };
