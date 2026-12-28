var { GROUPS, groupsFor, pickTools, instructions, CHANGES_SCREEN } = require('../tools');
var { asksForCommand } = require('../terminal');
var { toGeminiSchema, friendlyError: friendlyError2, generate } = require('./shared');
var { LIGHT: LIGHT2 } = require('../models');
var { client, isGroq } = require('./client');
var MAX_STEPS = 60;
var clock = () => (/* @__PURE__ */ new Date()).toLocaleString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
var THOUSAND = "on a scale of 0 to 1000 across the screen in each direction";
function dropOldPictures(places, { most = 4, keep = 1 } = {}) {
  if (places.length > most) for (const drop of places.splice(0, places.length - keep)) drop();
}
// sharp: Google's finest reading of a picture, which it advises for work on a screen. Small text and small buttons are lost without it.
var FINEST = { level: "MEDIA_RESOLUTION_ULTRA_HIGH" };
var dull = false; // Once a model or key has refused it.
var withoutFinest = (contents) => contents.map((c) => ({ ...c, parts: c.parts?.map(({ mediaResolution, ...p }) => p) }));
function gemini({ apiKey, model, baseUrl, groqKey, groqUrl, thinking = "MEDIUM", sharp = !isGroq(model), small = true }) {
  const ai = client({ apiKey, baseUrl, groqKey, groqUrl });
  const image = (i2) => ({ inlineData: { mimeType: "image/jpeg", data: i2.data }, ...sharp && !dull ? { mediaResolution: FINEST } : {} });
  let using = model;
  let contents;
  let config;
  const seen = [];
  const show = (parts, i2) => {
    const p = image(i2);
    parts.push(p);
    seen.push(() => {
      delete p.inlineData;
      delete p.mediaResolution;
      p.text = "(An older picture of the screen was here.)";
    });
  };
  const declare = (tools) => [{ functionDeclarations: tools.map((t2) => ({ name: t2.name, description: t2.description, parameters: toGeminiSchema(t2.parameters) })) }];
  return {
    unit: THOUSAND,
    setTools(tools) {
      config = { ...config, tools: declare(tools) };
    },
    begin(system, tools, text, img) {
      config = { systemInstruction: system, thinkingConfig: { thinkingLevel: thinking }, tools: declare(tools) };
      const parts = [];
      if (img) show(parts, img);
      parts.push({ text });
      contents = [{ role: "user", parts }];
    },
    async next(signal) {
      const go = () => generate(ai, { model: using, contents, config: { ...config, abortSignal: signal } }, { chosen: model, midway: contents.length > 1, tryFor: thinking === "HIGH" ? 12e4 : 6e4, small });
      const res = await go().catch((e2) => {
        if (dull || !/media.?resolution/i.test(String(e2?.message))) throw e2;
        dull = true;
        contents = withoutFinest(contents);
        return go();
      });
      using = res.answeredBy === LIGHT2 ? model : res.answeredBy;
      const content = res.candidates?.[0]?.content;
      if (!content?.parts?.length) throw new Error(`The AI gave no answer (${res.candidates?.[0]?.finishReason || res.promptFeedback?.blockReason || "empty"})`);
      contents.push(content);
      const u = res.usageMetadata || {};
      return {
        model: res.answeredBy,
        usage: { input: u.promptTokenCount, output: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0), cached: u.cachedContentTokenCount },
        text: content.parts.filter((p) => p.text && !p.thought).map((p) => p.text).join(""),
        calls: content.parts.filter((p) => p.functionCall).map((p) => ({ id: p.functionCall.id, name: p.functionCall.name, args: p.functionCall.args || {}, ...p.functionCall.bad ? { bad: true } : {} }))
      };
    },
    results(list, extra) {
      const parts = list.map((r2) => ({ functionResponse: { ...r2.id ? { id: r2.id } : {}, name: r2.name, response: r2.error ? { error: r2.error } : { result: r2.result } } }));
      for (const r2 of list) if (r2.image) show(parts, r2.image);
      if (extra) parts.push({ text: extra });
      contents.push({ role: "user", parts });
      dropOldPictures(seen);
    }
  };
}
var LOOKS = /* @__PURE__ */ new Set(["look", "read_window", "zoom", "recall_screen", "list_controls", "list_displays", "list_windows", "web_answer", "app_tools", "recall"]);
var actsOn = (text) => /^(?:please\s+|can you\s+|could you\s+)?(?:open|click|press|type|go|switch|close|send|add|save|scroll|create|make|move|fill|turn|start|play|search|delete|submit|write)\b/i.test(text.trim());
var CLAIMS = /\b(done|opened|clicked|sent|typed|added|saved|closed|switched|deleted|submitted|completed|finished|turned (?:on|off)|scrolled|created|moved|filled)\b/i;
var DENIES = /\b(not|n't|cannot|unable|couldn|failed|already|should i|do you want|would you)\b|\?/i;
var StepEngine = class {
  constructor(opts) {
    Object.assign(this, opts);
    this.talk = [];
    this.later = [];
  }
  async start() {
    this.closed = false;
  }
  frame() {
  }
  audio() {
  }
  audioPaused() {
  }
  async send(text) {
    if (this.running) {
      this.later.push(text);
      return;
    }
    this.running = true;
    this.abort = new AbortController();
    this.emit("status", "thinking");
    try {
      const answer = await this.work(text);
      this.talk.push(`Person: ${text}`, `Athena: ${answer || "(done)"}`);
      this.talk = this.talk.slice(-12);
    } catch (e2) {
      if (!this.abort.signal.aborted) this.emit("error", friendlyError2(e2));
    } finally {
      this.running = false;
      this.emit("turn");
      if (!this.closed) this.emit("status", "ready");
    }
    const next = this.later.splice(0).join("\n");
    if (next && !this.closed) await this.send(next);
  }
  // A job from the talking model or a watch. The answer comes back instead of being shown.
  async job(text, signal) {
    if (this.running) throw new Error("Another job is still running. Wait for it, or stop it first.");
    this.running = true;
    this.closed = false;
    this.abort = new AbortController();
    const stop = () => this.abort.abort();
    if (signal?.aborted) stop();
    signal?.addEventListener("abort", stop, { once: true });
    try {
      const answer = await this.work(text, true);
      if (this.abort.signal.aborted) throw new Error("The person stopped this.");
      this.talk.push(`Person: ${text}`, `Athena: ${answer || "(done)"}`);
      this.talk = this.talk.slice(-12);
      return answer;
    } catch (e2) {
      throw this.abort.signal.aborted ? new Error("The person stopped this.") : friendlyError2(e2);
    } finally {
      this.running = false;
      signal?.removeEventListener("abort", stop);
    }
  }
  // Something the person adds while a job runs. It is told to the model at its next step.
  add(text) {
    if (this.running) this.later.push(text);
    return this.running;
  }
  async work(text, spoken = false) {
    const ai = gemini(this);
    this.computer.sharp = !isGroq(this.model);
    const look = () => this.screen.look(void 0, this.computer.sharp);
    const [img, words] = await Promise.all([
      look().catch((e2) => {
        if (/private app/i.test(e2.message)) return void 0;
        throw e2;
      }),
      this.computer.brief().catch(() => "")
    ]);
    const [w, h2] = [1e3, 1e3];
    this.toScreen = (x2, y, n, closeup) => {
      const p = closeup || this.screen.place(n);
      return { x: p.bounds.x + Math.min(w, Math.max(0, x2)) / w * p.bounds.width, y: p.bounds.y + Math.min(h2, Math.max(0, y)) / h2 * p.bounds.height };
    };
    this.fromScreen = (x2, y) => {
      const p = this.screen.placeAt(x2, y);
      return { x: Math.round((x2 - p.bounds.x) / p.bounds.width * w), y: Math.round((y - p.bounds.y) / p.bounds.height * h2), display: p.n };
    };
    const history = this.talk.length ? `Earlier in this conversation:
${this.talk.join("\n")}

New request: ` : "";
    const displays2 = this.screen.count?.() ?? 2;
    const about = `${this.talk.slice(-4).join(" ")} ${text}`;
    let groups = groupsFor(about, { terminal: asksForCommand(text), apps: !!this.about?.().apps });
    const tools = () => pickTools(ai.unit, { groups, displays: displays2, recall: !!this.about?.().recall, golem: !!this.about?.().golem });
    ai.begin(
      instructions({ unit: ai.unit, scripts: this.scripts.all(), custom: this.custom, voice: false, now: clock(), about: this.about?.(about), groups, edits: /\b(anansi|nana|athena|golem|edit|to-?\s?do)/i.test(about) }),
      tools(),
      `${history}${text}${spoken ? "\n\n[Athena] The person is listening, not reading. End with one short plain sentence that says what happened or what you found. No Markdown, no web addresses." : ""}${words ? `

${words}` : ""}`,
      img
    );
    const said = [];
    let used = 0;
    let limit = Number(this.limit) || 0;
    const record = { tried: 0, failed: "", asked: false };
    for (let step = 0; step < MAX_STEPS; step++) {
      const turn = await ai.next(this.abort.signal);
      if (turn.model) this.emit("model", turn.model);
      if (turn.usage) {
        this.emit("usage", { ...turn.usage, model: turn.model });
        used += (turn.usage.input || 0) + (turn.usage.output || 0);
      }
      if (this.closed || this.abort.signal.aborted) return said.join(" ");
      if (turn.text) {
        said.push(turn.text);
        this.emit("text", { role: "anansi", delta: turn.text + "\n" });
      }
      if (!turn.calls.length) {
        const claim = turn.text && CLAIMS.test(turn.text) && !DENIES.test(turn.text);
        if (claim && !record.tried && !record.asked && actsOn(text)) {
          record.asked = true;
          ai.results([], "[Athena's own record, not the person] No action was done for this request, so this is not finished. Do it now, or tell the person plainly that it is not done.");
          continue;
        }
        if (claim && record.failed) this.emit("text", { role: "anansi", delta: `One step did not go through: ${record.failed.replace(/_/g, " ")}.
` });
        return said.join(" ");
      }
      if (limit && used > limit) {
        const go = await this.computer.approve({ action: `Keep going? This request has used about ${Math.round(used / 1e3)},000 tokens so far.`, reason: "It passed the limit in Settings" });
        if (!go || this.closed || this.abort.signal.aborted) {
          this.emit("text", { role: "anansi", delta: "I stopped at your usage limit.\n" });
          return said.join(" ");
        }
        limit += Number(this.limit);
        this.emit("status", "working");
      }
      this.emit("status", "working");
      const results = [];
      let changed = false;
      let failed = false;
      let wordsEnough = false;
      for (const call of turn.calls) {
        if (call.bad) {
          results.push({ ...call, error: "The values were not valid JSON" });
          failed = true;
          continue;
        }
        if (failed) {
          results.push({ ...call, error: "Not done, because an earlier step failed." });
          continue;
        }
        if (call.name === "more_tools") {
          const g = GROUPS[call.args?.group]?.when ? call.args.group : null;
          if (g) {
            groups = [.../* @__PURE__ */ new Set([...groups, g])];
            ai.setTools(tools());
          }
          results.push({ id: call.id, name: call.name, ...g ? { result: `You can now use: ${GROUPS[g].tools.join(", ")}.` } : { error: "There is no such group" } });
          continue;
        }
        this.emit("action", { tool: call.name, args: call.args });
        const r2 = await this.computer.run(call.name, call.args, this.toScreen);
        wordsEnough = !!r2.words;
        if (this.abort.signal.aborted) return said.join(" ");
        results.push({ id: call.id, name: call.name, ...r2 });
        if (r2.error) failed = true;
        if (CHANGES_SCREEN.has(call.name)) changed = true;
        if (!LOOKS.has(call.name)) {
          record.tried++;
          record.failed = r2.error ? call.name : "";
        }
        if (r2.stopped) this.halt = true;
      }
      const last = results[results.length - 1];
      if (changed && (!wordsEnough || this.thinking !== "LOW") && !this.halt && !last.error && !last.image) last.image = await look().catch(() => void 0);
      if (this.halt) {
        this.halt = false;
        return said.join(" ");
      }
      ai.results(results, this.later.splice(0).join("\n"));
      this.emit("status", "thinking");
    }
    this.emit("text", { role: "anansi", delta: "I stopped after 60 steps. Tell me to keep going if you want me to continue." });
    return said.join(" ");
  }
  stop() {
    this.closed = true;
    this.later = [];
    this.abort?.abort();
  }
};
module.exports = { StepEngine, gemini };
