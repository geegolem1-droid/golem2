var fs3 = require("node:fs");
var path2 = require("node:path");
var Kept = class {
  constructor(file, start) {
    this.file = file;
    this.data = start;
    try {
      this.data = { ...start, ...JSON.parse(fs3.readFileSync(file, "utf8")) };
    } catch (e2) {
      if (e2.code !== "ENOENT") try {
        fs3.renameSync(file, file + ".damaged");
      } catch {
      }
    }
  }
  save() {
    fs3.mkdirSync(path2.dirname(this.file), { recursive: true });
    fs3.writeFileSync(this.file + ".tmp", JSON.stringify(this.data));
    fs3.renameSync(this.file + ".tmp", this.file);
  }
};
var SECRET = /\b(password|passcode|pass ?word|pin( code| number)?|cvv|cvc|social security|ssn|api ?key|secret key|private key|security code|one.?time code)\b|\b(?:\d[ -]?){13,19}\b|\b(sk|pk|ghp|gho|xox[abp]|AIza)[-_]?[A-Za-z0-9_-]{12,}/i;
var isSecret = (text) => SECRET.test(String(text));
// For the steps and lists of scripts. A button called Pin is no secret, a pin with a number behind it is.
var holdsSecret = (text) => isSecret(String(text).replace(/\bpin\b(?!\W{0,4}(is\b|code\b|number\b|\d))/gi, " "));
module.exports = { Kept, isSecret, holdsSecret };
