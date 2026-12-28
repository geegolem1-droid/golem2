var { spawn: spawn2 } = require("node:child_process");
var fs3 = require("node:fs");
var os = require("node:os");
var path2 = require("node:path");
var MAX_COMMAND = 4e3;
var MAX_OUTPUT = 12e3;
var PLACE = String.raw`(?:terminal|command prompt|command line|powershell|cmd|console)`;
var TOOLS = String.raw`(?:git|npm|npx|node|pnpm|yarn|python3?|py|pip3?|winget|choco|scoop|docker|cargo|go|dotnet|java|ipconfig|ping|systeminfo|tasklist|whoami|hostname|sfc|dir|ls|cd|mkdir|echo)`;
function asksForCommand(text) {
  const t2 = String(text || "").trim().toLowerCase().replace(/^(?:please|hey|ok|okay|athena|anansi|[,\s])+/, "");
  if (!t2) return false;
  if (directCommand2(text)) return true;
  if (new RegExp(String.raw`\b(?:don'?t|do not|never|without|stop|no)\b[^.;!?]*\b(?:${PLACE}|commands?)\b`).test(t2)) return false;
  if (/^how (?:do|can|should|would|could) (?:i|you|we)\b/.test(t2)) return false;
  if (/^(?:what|why|who|where|when|which|is|are|does|did|explain|tell me (?:about|what|why))\b/.test(t2) && !/\b(?:run|execute|use|using)\b/.test(t2)) return false;
  return new RegExp(String.raw`\b(?:use|using|in|into|with|via|through|from|on|open)\s+(?:the |my |a |windows )*${PLACE}\b`).test(t2) || /\b(?:run|execute|do|use|enter|type|try)\b[^.!?]*\bcommands?\b/.test(t2) || /\b(?:run|execute)\s+[`"“']/.test(t2) || new RegExp(String.raw`\b(?:run|execute)\s+${TOOLS}\b`).test(t2);
}
function directCommand2(text) {
  const t2 = String(text || "").trim();
  let m2 = /^\/(terminal|powershell|cmd)\s+([\s\S]+)$/i.exec(t2);
  if (m2) return { command: m2[2].trim(), shell: m2[1].toLowerCase() === "cmd" ? "cmd" : "powershell" };
  m2 = /^(?:please\s+|(?:athena|anansi),?\s+)*(?:run|execute)\s+(?:the\s+|this\s+)?(?:terminal\s+)?command\s*:\s*([\s\S]+)$/i.exec(t2);
  return m2 ? { command: m2[1].trim().replace(/^`+|`+$/g, ""), shell: "powershell" } : null;
}
var flat = (s2) => String(s2).replace(/\s+/g, " ").trim().toLowerCase();
function saidExactly(command, request) {
  const c = flat(command);
  const said = flat(request);
  const part = /[\w\\/.:-]/;
  for (let at = c ? said.indexOf(c) : -1; at >= 0; at = said.indexOf(c, at + 1)) {
    if (!(part.test(said[at - 1] || " ") && part.test(c[0])) && !/[\w\\/:-]/.test(said[at + c.length] || " ")) return true;
  }
  return false;
}
var LOOKS_ONLY = [
  /^(?:dir|ls|gci|get-childitem|tree)(?: [\w .:\\/~*-]+)?$/i,
  /^(?:pwd|get-location|whoami|hostname|ver|systeminfo|tasklist|get-process|get-date|get-computerinfo|get-volume|get-psdrive)$/i,
  /^ipconfig(?: \/all)?$/i,
  /^git (?:status|branch|remote -v|log(?: --oneline)?(?: -\d+)?)$/i,
  /^(?:node|npm|npx|python|python3|py|pip|git|java|dotnet|winget) (?:--version|-v|-version|version)$/i,
  /^(?:npm|pip|winget) list$/i,
  /^where(?:\.exe)? [\w.-]+$/i
];
var looksOnly = (command) => {
  const c = command.trim();
  return !/\\\\|\/\//.test(c) && LOOKS_ONLY.some((r2) => r2.test(c));
};
var DANGERS = [
  [/(?:^|[;&|({\n]|\/c|-c|-command|sudo)\s*(?:rm|del|erase|rd|rmdir|ri|remove-item|clear-recyclebin|clear-content|cipher)\b/i, "delete things for good"],
  [/(?:^|[;&|({\n]|\/c|-c|-command|sudo)\s*(?:format|format-volume|diskpart|clear-disk|initialize-disk|bcdedit|vssadmin|wbadmin)\b/i, "erase or change a disk"],
  [/\b(?:shutdown|restart-computer|stop-computer|logoff)\b/i, "shut down or sign out"],
  [/\b(?:stop-process|taskkill|kill|spps)\b/i, "close a running program without saving"],
  [/\b(?:reg(?:\.exe)? (?:add|delete|import)|hk(?:lm|cu|cr):|set-executionpolicy|set-mppreference|add-mppreference|netsh|icacls|takeown|schtasks|net1? (?:user|localgroup|stop)|sc(?:\.exe)? (?:delete|stop|config)|set-service|stop-service|new-service|register-scheduledtask|setx)\b/i, "change Windows settings or security"],
  [/\b(?:runas|-verb)\b/i, "run as administrator"],
  [/\b(?:iex|invoke-expression|mshta|rundll32|regsvr32|bitsadmin|certutil)\b|-e(?:nc|ncodedcommand)?\s+[a-z0-9+/=]{16,}|downloadstring/i, "run code that this command hides or downloads"],
  [/\bgit\s+(?:push\b.*(?:-f\b|--force)|reset\s+--hard|clean\b)|\b(?:uninstall|publish)\b/i, "remove or publish something in a way that is hard to undo"]
];
var danger = (command) => DANGERS.find(([r2]) => r2.test(command))?.[1] || null;
var tidy = (s2) => s2.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trimEnd();
var clip2 = (s2) => s2.length > MAX_OUTPUT ? `${s2.slice(0, MAX_OUTPUT * 0.6)}
[\u2026 ${s2.length - MAX_OUTPUT} characters left out \u2026]
${s2.slice(-MAX_OUTPUT * 0.4)}` : s2;
var Terminal2 = class {
  constructor({ platform = process.platform, home = os.homedir() } = {}) {
    this.windows = platform === "win32";
    this.folder = home;
    this.home = home;
    this.child = null;
  }
  goTo(folder) {
    const text = String(folder).trim().replace(/^["']|["']$/g, "").replace(/^~(?=$|[\\/])/, this.home).replace(/%(\w+)%|\$env:(\w+)/gi, (all, a, b) => process.env[a || b] ?? all);
    const full = path2.resolve(this.folder, text);
    let ok = false;
    try {
      ok = fs3.statSync(full).isDirectory();
    } catch {
    }
    if (!ok) throw new Error(`There is no folder ${full}. Nothing was run.`);
    this.folder = full;
  }
  start(command, shell2, options) {
    if (!this.windows) return spawn2("sh", ["-c", command], options);
    if (shell2 === "cmd") return spawn2("cmd.exe", ["/d", "/s", "/v:on", "/c", '"chcp 65001 >nul & %ComSpec% /d /s /v:off /c "!ANANSI_COMMAND!""'], { ...options, env: { ...process.env, ANANSI_COMMAND: command }, windowsVerbatimArguments: true });
    return spawn2("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", `[Console]::OutputEncoding = [Text.Encoding]::UTF8; $ProgressPreference = 'SilentlyContinue'; ${command}`], options);
  }
  // Runs a command in the background and gives back what it printed.
  run(command, { shell: shell2 = "powershell", seconds = 60 } = {}) {
    const move = /^(?:cd|chdir|set-location)\s+(?:\/d\s+)?([^;&|]+)$/i.exec(command.trim());
    if (move) {
      this.goTo(move[1]);
      return Promise.resolve({ code: 0, output: `Now in ${this.folder}`, ms: 0 });
    }
    const started = Date.now();
    return new Promise((resolve, reject) => {
      const child = this.start(command, shell2, { cwd: this.folder, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
      this.child = child;
      let output = "";
      let ended = "";
      const read = (stream) => {
        stream.setEncoding("utf8");
        stream.on("data", (d) => {
          output += d;
          if (output.length > MAX_OUTPUT * 20) output = output.slice(0, MAX_OUTPUT * 8) + output.slice(-MAX_OUTPUT * 8);
        });
      };
      read(child.stdout);
      read(child.stderr);
      const timer = setTimeout(() => {
        ended = "time";
        this.kill(child);
      }, seconds * 1e3);
      this.halt = () => {
        ended = "stop";
        this.kill(child);
      };
      const done = (code) => {
        clearTimeout(timer);
        if (this.child === child) {
          this.child = null;
          this.halt = null;
        }
        resolve({ code, output: clip2(tidy(output)), ms: Date.now() - started, ended });
      };
      child.on("error", (e2) => {
        clearTimeout(timer);
        this.child = null;
        reject(new Error(`The terminal could not start: ${e2.message}`));
      });
      child.on("exit", (code) => setTimeout(() => done(code), 60));
    });
  }
  // Opens a real terminal window, for commands that keep running or ask questions.
  open(command, { shell: shell2 = "powershell" } = {}) {
    if (!this.windows) throw new Error("A terminal window can only be opened on Windows");
    const inner = shell2 === "cmd" ? "Start-Process cmd.exe -ArgumentList '/k %ANANSI_COMMAND%'" : "Start-Process powershell.exe -ArgumentList '-NoLogo','-NoExit','-Command','& ([scriptblock]::Create($env:ANANSI_COMMAND))'";
    return new Promise((resolve, reject) => {
      const child = spawn2("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", inner], { cwd: this.folder, windowsHide: true, stdio: "ignore", env: { ...process.env, ANANSI_COMMAND: command } });
      child.on("error", reject);
      child.on("exit", (code) => code ? reject(new Error("The terminal window did not open")) : resolve());
    });
  }
  kill(child) {
    if (this.windows) spawn2("taskkill.exe", ["/pid", String(child.pid), "/t", "/f"], { windowsHide: true, stdio: "ignore" }).on("error", () => child.kill());
    else child.kill("SIGKILL");
  }
  stop() {
    this.halt?.();
  }
};
module.exports = { Terminal: Terminal2, asksForCommand, directCommand: directCommand2, saidExactly, looksOnly, danger, MAX_COMMAND };
