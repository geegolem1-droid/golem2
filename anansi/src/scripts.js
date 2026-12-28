var { withoutCall } = require('./name');
var { holdsSecret } = require('./keep');
var key = (keys) => ({ tool: "press_keys", args: { keys } });
var type = (text, press_enter = false) => ({ tool: "type_text", args: { text, press_enter } });
var wait = (seconds) => ({ tool: "wait", args: { seconds } });
var url = (u) => ({ tool: "open_url", args: { url: u } });
var app2 = (name) => ({ tool: "open_app", args: { name } });
var S2 = (name, description, params, steps) => ({ name, description, params, steps });
// A web page with the person's own list of edits. Its address is in Settings, never in the code.
var EDITS = { title: "Project edits" };
var EDITS_PAGE = /^https:\/\/claude\.ai\/[\w\/-]{8,200}$/;
var NEEDS_PAGE = new Set(["todo", "add_edit"]);
// Before 3.0.0 the address was written in the program itself. text: the program that this one replaced.
var pageIn = (text) => { const m = /url: "(https:\/\/claude\.ai\/artifact\/[A-Za-z0-9]{10,60})", title: "Project edits"/.exec(String(text)); return m ? m[1] : ""; };
var openEdits = { tool: "open_url", args: { url: "{{edits_page}}", title: EDITS.title } };
var BUILT_IN = [
  // Buttons and fields
  S2("click_button", "Click a button, link, tab or menu item by its visible name", ["name"], [{ tool: "click_control", args: { name: "{{name}}" } }]),
  S2("double_click_item", "Double-click a file, icon or list item by name", ["name"], [{ tool: "click_control", args: { name: "{{name}}", count: 2 } }]),
  S2("right_click_item", "Open the right-click menu of an item by name", ["name"], [{ tool: "click_control", args: { name: "{{name}}", button: "right" } }]),
  S2("fill_field", "Replace the text in a named field", ["field", "text"], [{ tool: "click_control", args: { name: "{{field}}" } }, key("ctrl+a"), { tool: "type_text", args: { into: "{{field}}", text: "{{text}}", keep_selection: true } }]),
  S2("open_menu_item", "Open a menu and choose an item", ["menu", "item"], [{ tool: "click_control", args: { name: "{{menu}}" } }, wait(0.4), { tool: "click_control", args: { name: "{{item}}" } }]),
  S2("close_popup", "Dismiss a pop-up or menu", [], [key("escape")]),
  S2("next_field", "Move to the next field", [], [key("tab")]),
  // Text
  S2("select_all", "Select everything", [], [key("ctrl+a")]),
  S2("copy", "Copy the selection", [], [key("ctrl+c")]),
  S2("copy_all", "Copy everything in the current field or page", [], [key("ctrl+a"), wait(0.1), key("ctrl+c")]),
  S2("cut", "Cut the selection", [], [key("ctrl+x")]),
  S2("paste", "Paste", [], [key("ctrl+v")]),
  S2("paste_plain", "Paste without formatting", [], [key("ctrl+shift+v")]),
  S2("undo", "Undo", [], [key("ctrl+z")]),
  S2("redo", "Redo", [], [key("ctrl+y")]),
  S2("find_text", "Find text in the current page or document", ["text"], [key("ctrl+f"), wait(0.3), type("{{text}}", true)]),
  // Files
  S2("save", "Save", [], [key("ctrl+s")]),
  S2("save_as", "Save under a new file name", ["filename"], [key("ctrl+shift+s"), wait(1), key("ctrl+a"), type("{{filename}}", true)]),
  S2("print", "Open the print window", [], [key("ctrl+p")]),
  S2("new_document", "New document or window", [], [key("ctrl+n")]),
  S2("open_files", "Open File Explorer", [], [key("win+e")]),
  S2("rename_file", "Rename the selected file", ["name"], [key("f2"), wait(0.2), key("ctrl+a"), type("{{name}}", true)]),
  S2("new_folder", "Make a new folder in File Explorer", ["name"], [key("ctrl+shift+n"), wait(0.6), type("{{name}}", true)]),
  // Web
  S2("go_to_site", "Open a website", ["url"], [url("{{url}}")]),
  S2("google", "Search Google", ["query"], [url("https://www.google.com/search?q={{query|url}}")]),
  S2("youtube", "Search YouTube", ["query"], [url("https://www.youtube.com/results?search_query={{query|url}}")]),
  S2("new_tab", "New browser tab", [], [key("ctrl+t")]),
  S2("new_tab_in", 'New tab in another browser window, such as "other"', ["window"], [{ tool: "open_tab", args: { window: "{{window}}" } }]),
  S2("open_in", "Open a website in a new tab of another browser window", ["url", "window"], [{ tool: "open_tab", args: { url: "{{url}}", window: "{{window}}" } }]),
  S2("close_tab", "Close the current tab", [], [key("ctrl+w")]),
  S2("reopen_tab", "Reopen the last closed tab", [], [key("ctrl+shift+t")]),
  S2("next_tab", "Next tab", [], [key("ctrl+tab")]),
  S2("previous_tab", "Previous tab", [], [key("ctrl+shift+tab")]),
  S2("refresh", "Refresh", [], [key("f5")]),
  S2("go_back", "Back", [], [key("alt+left")]),
  S2("go_forward", "Forward", [], [key("alt+right")]),
  S2("zoom_in", "Make the page bigger", [], [key("ctrl+plus")]),
  S2("zoom_out", "Make the page smaller", [], [key("ctrl+minus")]),
  // Moving around
  S2("scroll_down", "Scroll down one screen", [], [{ tool: "scroll", args: { direction: "down", amount: 7 } }]),
  S2("scroll_up", "Scroll up one screen", [], [{ tool: "scroll", args: { direction: "up", amount: 7 } }]),
  S2("top_of_page", "Go to the top", [], [key("ctrl+home")]),
  S2("bottom_of_page", "Go to the bottom", [], [key("ctrl+end")]),
  // Windows and apps
  S2("open_app", "Open an app", ["name"], [app2("{{name}}")]),
  S2("switch_to", "Bring a window to the front", ["title"], [{ tool: "switch_window", args: { window: "{{title}}" } }]),
  S2("close_window", "Close the current window", [], [key("alt+f4")]),
  S2("minimize", "Minimize the current window", [], [key("win+down"), key("win+down")]),
  S2("maximize", "Maximize the current window", [], [key("win+up")]),
  S2("snap_left", "Put the window on the left half", [], [key("win+left")]),
  S2("snap_right", "Put the window on the right half", [], [key("win+right")]),
  S2("show_desktop", "Show the desktop", [], [key("win+d")]),
  S2("scan_qr", "Read the QR codes on the screen", [], [{ tool: "scan_qr", args: {} }]),
  S2("drag", "Drag something onto something else, by their names", ["from", "to"], [{ tool: "drag", args: { from: "{{from}}", to: "{{to}}" } }]),
  S2("screenshot", "Start the Windows screenshot tool", [], [key("win+shift+s")]),
  S2("settings", "Open Windows Settings", [], [key("win+i")]),
  S2("lock", "Open the lock screen", [], [{ tool: "lock_computer", args: {} }]),
  // Sound and media
  S2("play_pause", "Play or pause media", [], [key("mediaplaypause")]),
  S2("next_track", "Next track", [], [key("medianext")]),
  S2("previous_track", "Previous track", [], [key("mediaprev")]),
  S2("mute", "Mute or unmute", [], [key("volumemute")]),
  S2("volume_up", "Turn the volume up", [], Array(5).fill(key("volumeup"))),
  S2("volume_down", "Turn the volume down", [], Array(5).fill(key("volumedown"))),
  // The list of project edits
  S2("todo", "Open your to-do list of edits for Athena and Golem", [], [openEdits]),
  S2("add_edit", "Add an edit to the Athena or Golem to-do list", ["project", "text"], [openEdits, { tool: "type_text", args: { into: "New edit for {{project}}", patience: 15, text: "{{text}}", press_enter: true } }]),
  // Notes and drawings on the screen
  S2("sticky_note", "Put a note on the screen that stays there", ["text"], [{ tool: "notes", args: { action: "add", text: "{{text}}" } }]),
  S2("show_notes", "Show your notes", [], [{ tool: "notes", args: { action: "show" } }]),
  S2("hide_notes", "Hide your notes without deleting them", [], [{ tool: "notes", args: { action: "hide" } }]),
  S2("restore_note", "Bring back the last note you removed", [], [{ tool: "notes", args: { action: "restore" } }]),
  S2("clear_drawings", "Remove drawings and gold rings. Notes stay", [], [{ tool: "clear_drawings", args: {} }]),
  // Writing
  S2("note", "Open Notepad and write something", ["text"], [app2("Notepad"), wait(1.2), type("{{text}}")])
];
// A place for a value: {{name}}, or with a change to it, such as {{n|2}} for 07, {{name|url}} or {{name|without:IMG_}}.
var HOLE = /\{\{(\w+)((?:\|[^{}|]+)*)\}\}/g;
var CHANGES = {
  url: encodeURIComponent,
  lower: (v) => v.toLowerCase(),
  upper: (v) => v.toUpperCase(),
  title: (v) => v.toLowerCase().replace(/(^|[\s(\-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()),
  first: (v) => v.trim().split(/\s+/)[0],
  last: (v) => v.trim().split(/\s+/).at(-1),
  trim: (v) => v.replace(/\s+/g, " ").trim()
};
function change(value, how) {
  if (/^\d{1,2}$/.test(how)) return value.padStart(Number(how), "0");
  const m2 = /^(without|swap|start|end):([\s\S]+)$/.exec(how);
  if (m2) {
    if (m2[1] === "start") return value.slice(0, Number(m2[2]) || 0);
    if (m2[1] === "end") return value.slice(-(Number(m2[2]) || value.length));
    const [was, now = ""] = m2[1] === "swap" ? m2[2].split(">") : [m2[2]];
    return was ? value.split(was).join(now) : value;
  }
  if (!Object.hasOwn(CHANGES, how)) throw new Error(`"${how}" is not a change that a script knows. There are url, lower, upper, title, first, last, trim, a number of digits such as 2, without:words, swap:old>new, start:4 and end:4`);
  return CHANGES[how](value);
}
function fill(value, params) {
  if (typeof value === "string") {
    return value.replace(HOLE, (_, name, how) => {
      if (!(name in params)) throw new Error(`This script needs "${name}"`);
      return how.split("|").slice(1).reduce(change, String(params[name]));
    });
  }
  if (Array.isArray(value)) return value.map((v) => fill(v, params));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, params)]));
  return value;
}
var ScriptLibrary2 = class {
  constructor(store2) {
    this.store = store2;
  }
  all() {
    return [...BUILT_IN.filter((s2) => !NEEDS_PAGE.has(s2.name) || this.editsPage()), ...(this.store.get("scripts") || []).map((s2) => ({ ...s2, custom: true }))];
  }
  editsPage() {
    const page = String(this.store.get("editsPage") || "").trim();
    return EDITS_PAGE.test(page) ? page : "";
  }
  find(name) {
    const want = String(name).toLowerCase().replace(/[\s-]+/g, "_");
    return this.all().find((s2) => s2.name === want);
  }
  resolve(name, params = {}) {
    const script = this.find(name);
    if (!script) throw new Error(`There is no script called "${name}"`);
    if (script.name === "add_edit") params = { ...params, project: /golem/i.test(params.project) ? "Golem" : "Athena" };
    if (NEEDS_PAGE.has(script.name)) params = { ...params, edits_page: this.editsPage() };
    return fill(script.steps, params);
  }
  // each: a script that does its steps once for every item. find: where the items come from next time. See src/repeats.js.
  save({ name, description, params = [], steps, each, find, expect, landing, asks, made }, allowedTools) {
    const id = String(name || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    if (!id) throw new Error("The script needs a name");
    if (BUILT_IN.some((s2) => s2.name === id)) throw new Error(`"${id}" is a built-in script`);
    if (!Array.isArray(steps) || !steps.length || steps.length > 60) throw new Error("A script needs between 1 and 60 steps");
    for (const s2 of steps) if (!allowedTools.includes(s2?.tool)) throw new Error(`A script cannot use "${s2?.tool}"`);
    const script = { name: id, description: String(description || id), params: params.map(String), steps: steps.map((s2) => ({ tool: s2.tool, args: s2.args || {}, ...s2.still ? { still: true } : {} })), ...each ? { each: true, find: find || null, expect: expect || null, landing: landing || null, asks: asks || [] } : {}, made: made || new Date().toISOString() };
    if (holdsSecret(JSON.stringify(script.steps))) throw new Error("Not saved, because there is something in it that looks like a password, a key or a card number.");
    this.store.set("scripts", [...(this.store.get("scripts") || []).filter((s2) => s2.name !== id), script]);
    return script;
  }
  remove(name) {
    this.store.set("scripts", (this.store.get("scripts") || []).filter((s2) => s2.name !== name));
  }
  // Turns a slash command such as "/google red shoes" or "/fill_field Email | me@x.com" into a script run.
  parseSlash(text) {
    const m2 = /^\/(\S+)\s*([\s\S]*)$/.exec(text.trim());
    if (!m2) return null;
    const script = this.find(m2[1]);
    if (!script) throw new Error(`There is no script called "${m2[1]}"`);
    const values = script.params.length > 1 ? m2[2].split("|").map((v) => v.trim()) : [m2[2].trim()];
    const params = {};
    script.params.forEach((p, i2) => {
      if (!values[i2]) throw new Error(`/${script.name} needs: ${script.params.join(" | ")}`);
      params[p] = values[i2];
    });
    return { name: script.name, params };
  }
  // Short, unmistakable commands skip the AI completely. Anything with more than one part goes to the AI.
  parseQuick(text) {
    const t2 = withoutCall(text.trim().replace(/[.!]+$/, ""));
    const where = /\s+(?:in|on)\s+(?:my|the)\s+((?:other|second)\s+(?:browser\s+|chrome\s+|edge\s+)?(?:window|monitor|screen|display))$/i.exec(t2);
    if (where) {
      const rest2 = t2.slice(0, where.index);
      if (/^(?:open|make|start|create)?\s*(?:up\s+)?(?:a\s+|another\s+)?(?:new\s+)?tab$/i.test(rest2)) return { name: "new_tab_in", params: { window: where[1] } };
      const site = /^(?:go to|open|visit)\s+((?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:\/\S*)?)(?:\s+in a new tab)?$/i.exec(rest2);
      return site ? { name: "open_in", params: { url: site[1], window: where[1] } } : null;
    }
    const other = /^(?:go|switch|change|move)\s+to\s+(?:my|the)\s+((?:other|second)\s+(?:window|monitor|screen|display))$/i.exec(t2);
    if (other) return { name: "switch_to", params: { title: other[1] } };
    if (/^(?:open|show|show me|go to)\s+(?:my\s+|the\s+)?(?:to-?\s?do(?:\s+list)?|project edits|edits? list)$/i.test(t2) && this.editsPage()) return { name: "todo", params: {} };
    const edit = /^add\s+["“]?([^\n]{2,300}?)["”]?\s+to\s+(?:my\s+|the\s+)?(anansi|nana|athena|golem)(?:'s)?\s+(?:to-?\s?do(?:\s+list)?|list|edits)$/i.exec(t2);
    if (edit && this.editsPage()) return { name: "add_edit", params: { project: edit[2][0].toUpperCase() + edit[2].slice(1).toLowerCase(), text: edit[1] } };
    const words = /^(?:(?:(?:take|make|add|write|new)\s+)?(?:a\s+)?(?:sticky\s+)?note\s*:|note to self\s*[:,]?)\s*([\s\S]+)$/i.exec(withoutCall(text));
    if (words) return { name: "sticky_note", params: { text: words[1].trim() } };
    if (/^(?:scan|read|check)\s+(?:(?:the|this|that|a|any)\s+)?qr(?:\s?codes?)?(?:\s+on\s+(?:the|my|this)\s+screen)?$/i.test(t2)) return { name: "scan_qr", params: {} };
    // A script that was saved for many items knows by itself which ones, so it needs no AI either.
    const mine = /^(?:please\s+)?(?:run|start|use|do)\s+(?:the\s+|my\s+)?(?:script\s+["\u201c']?([^"\u201d']{2,60}?)["\u201d']?|["\u201c']?([^"\u201d']{2,60}?)["\u201d']?\s+script)(?:\s+(?:now|again))?$/i.exec(t2);
    if (mine) {
      const script = this.find(mine[1] || mine[2]);
      return script && !script.params.length && (!script.each || script.find) ? { name: script.name, params: {} } : null;
    }
    if (t2.length > 60 || /[,;?\n]| and | then | with | in the | on the | for me/i.test(t2)) return null;
    const simple = {
      "scroll down": "scroll_down",
      "scroll up": "scroll_up",
      "go back": "go_back",
      "go forward": "go_forward",
      "refresh": "refresh",
      "reload": "refresh",
      "new tab": "new_tab",
      "open a new tab": "new_tab",
      "close tab": "close_tab",
      "close this tab": "close_tab",
      "reopen tab": "reopen_tab",
      "next tab": "next_tab",
      "previous tab": "previous_tab",
      "copy": "copy",
      "paste": "paste",
      "undo": "undo",
      "redo": "redo",
      "save": "save",
      "select all": "select_all",
      "mute": "mute",
      "unmute": "mute",
      "volume up": "volume_up",
      "volume down": "volume_down",
      "pause": "play_pause",
      "play": "play_pause",
      "next song": "next_track",
      "next track": "next_track",
      "minimize": "minimize",
      "maximize": "maximize",
      "show desktop": "show_desktop",
      "show the desktop": "show_desktop",
      "snap left": "snap_left",
      "snap right": "snap_right",
      "show my notes": "show_notes",
      "show notes": "show_notes",
      "hide my notes": "hide_notes",
      "hide notes": "hide_notes",
      "bring back my note": "restore_note",
      "clear drawings": "clear_drawings",
      "clear the drawings": "clear_drawings",
      "clear my drawings": "clear_drawings",
      "erase the drawings": "clear_drawings",
      "remove the drawings": "clear_drawings",
      "open settings": "settings",
      "open file explorer": "open_files",
      "take a screenshot": "screenshot",
      "top of page": "top_of_page",
      "bottom of page": "bottom_of_page"
    }[t2.toLowerCase()];
    if (simple) return { name: simple, params: {} };
    let m2;
    if (m2 = /^(?:go to|open|visit)\s+((?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:\/\S*)?)$/i.exec(t2)) return { name: "go_to_site", params: { url: m2[1] } };
    if (m2 = /^google\s+(.+)$/i.exec(t2)) return { name: "google", params: { query: m2[1] } };
    if ((m2 = /^(?:open|launch|start)\s+([\w][\w .+-]{1,28})$/i.exec(t2)) && !/^(a|an|the|my|this|that|it|new)\b/i.test(m2[1])) return { name: "open_app", params: { name: m2[1] } };
    if (m2 = /^switch to\s+([\w][\w .+-]{1,28})$/i.exec(t2)) return { name: "switch_to", params: { title: m2[1] } };
    if (m2 = /^(?:click|press)\s+(?:the\s+)?"?([^"]{2,40}?)"?(?:\s+button)$/i.exec(t2)) return { name: "click_button", params: { name: m2[1] } };
    return null;
  }
};
module.exports = { EDITS, pageIn, ScriptLibrary: ScriptLibrary2, BUILT_IN, fill, HOLE };
