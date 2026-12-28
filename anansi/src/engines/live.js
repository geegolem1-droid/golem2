var { EndSensitivity, GoogleGenAI, MediaResolution, Modality, TurnCoverage } = require('@google/genai');
var { pickTools, voiceTools, instructions, voiceInstructions, CHANGES_SCREEN } = require('../tools');
var { toGeminiSchema, friendlyError: friendlyError2 } = require('./shared');
var UNIT = "on a scale of 0 to 1000 across the display in each direction";
var FRAME_GAP_MS = 1e3;
var TALKING_MS = 12e3;
var TALKING_GAP_MS = 3e3;
var QUIET_GAP_MS = 2e4;
var VOICE_LEVEL = 0.02;
// How long a pause ends a sentence. Google's own 0.8 seconds cuts people off while they think of the next word.
var PAUSE_MS = 1000;
var LiveEngine = class {
  constructor(opts) {
    Object.assign(this, opts);
    this.lastFrameAt = 0;
    this.working = false;
    this.retries = 0;
    this.cancelled = /* @__PURE__ */ new Set();
  }
  // hands({ job, their_words }, signal) carries out a job on the screen. allowed() says whether the person really spoke to Athena.
  // attending() is false while Athena sleeps. words() are names to listen for. language is what the person speaks.
  get delegates() {
    return !!this.voice && !!this.hands;
  }
  // Newer settings first. If Google refuses them for this model, it connects without them.
  listening() {
    const words = (this.words?.() || []).map((w) => String(w).trim()).filter((w) => w && w.length <= 60);
    return this.plainEars ? {} : { customVocabulary: [...new Set(["Athena", "Anansi", ...words])].slice(0, 100) };
  }
  async start() {
    this.closed = false;
    this.ai ||= new GoogleGenAI({ apiKey: this.apiKey, httpOptions: { apiVersion: "v1beta", ...this.baseUrl ? { baseUrl: this.baseUrl } : {} } });
    let ready;
    let failed;
    const setup = new Promise((res, rej) => {
      ready = res;
      failed = rej;
    });
    const timer = setTimeout(() => failed(new Error("Gemini did not answer in time")), 15e3);
    const connecting2 = this.ai.live.connect({
      model: this.model,
      config: {
        responseModalities: [Modality.AUDIO],
        systemInstruction: this.delegates ? voiceInstructions({ recap: this.recap, custom: this.custom, about: this.about?.(), language: this.language, now: (/* @__PURE__ */ new Date()).toLocaleString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }) }) : instructions({ unit: UNIT, recap: this.voice ? this.recap : null, scripts: this.scripts.all(), custom: this.custom, voice: this.voice, about: this.about?.(), now: (/* @__PURE__ */ new Date()).toLocaleString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }) }),
        tools: [{ functionDeclarations: (this.delegates ? voiceTools : pickTools)(UNIT, { displays: this.screen.count?.() ?? 2, apps: !!this.about?.().apps, recall: !!this.about?.().recall, golem: !!this.about?.().golem }).map((t2) => ({ name: t2.name, description: t2.description, parameters: toGeminiSchema(t2.parameters), behavior: "BLOCKING" })) }],
        ...this.voiceName ? { speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: this.voiceName } } } } : {},
        inputAudioTranscription: this.listening(),
        outputAudioTranscription: {},
        // The whole conversation is paid for again with every answer, so it is kept short. The instructions always stay.
        contextWindowCompression: { triggerTokens: "32000", slidingWindow: { targetTokens: "12000" } },
        // Without this, Gemini ignores pictures sent while nobody is speaking, so it never sees what its clicks did.
        ...this.plainVideo ? {} : {
          realtimeInputConfig: {
            turnCoverage: TurnCoverage.TURN_INCLUDES_AUDIO_ACTIVITY_AND_ALL_VIDEO,
            ...this.plainEars ? {} : { automaticActivityDetection: { silenceDurationMs: PAUSE_MS, prefixPaddingMs: 200, endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW } }
          },
          // Four times the detail. The normal setting is too coarse to read a screen or judge positions.
          mediaResolution: MediaResolution.MEDIA_RESOLUTION_HIGH
        },
        sessionResumption: this.handle ? { handle: this.handle } : {}
      },
      callbacks: {
        onmessage: (m2) => {
          if (m2.setupComplete) ready();
          this.receive(m2).catch((e2) => this.emit("error", friendlyError2(e2)));
        },
        onerror: (e2) => failed(new Error(e2?.message || "Connection problem")),
        onclose: (e2) => {
          failed(new Error(e2?.reason || "The connection closed"));
          this.closedByServer(e2);
        }
      }
    });
    connecting2.catch(failed);
    setup.catch(() => {
    });
    try {
      this.session = await Promise.race([connecting2, setup.then(() => connecting2)]);
      await setup;
    } catch (e2) {
      this.closed = true;
      connecting2.then((s2) => s2.close(), () => {
      });
      if (!this.plainEars && !/key|quota|limit|permission/i.test(e2.message) && /vocabulary|transcription|activity|sensitivity|silence|padding|invalid|unknown name|unsupported|not supported|cannot find field/i.test(e2.message)) {
        this.plainEars = true;
        return this.start();
      }
      if (!this.plainVideo && /turn.?coverage|media.?resolution|invalid argument/i.test(e2.message) && !/key/i.test(e2.message)) {
        this.plainVideo = true;
        return this.start();
      }
      throw friendlyError2(e2);
    } finally {
      clearTimeout(timer);
    }
    this.open = true;
    this.retries = 0;
    this.emit("model", this.model);
    await this.sendFrame().catch(() => {
    });
  }
  async closedByServer(event) {
    if (this.closed || !this.open) return;
    this.open = false;
    if (this.handle && this.retries < 3) {
      this.retries++;
      this.emit("status", "connecting");
      await new Promise((r2) => setTimeout(r2, 400 * this.retries));
      if (this.closed) return;
      try {
        await this.start();
        this.emit("status", "ready");
        return;
      } catch {
      }
    }
    this.closed = true;
    this.emit("ended", friendlyError2(new Error(event?.reason || "Gemini ended the connection")));
  }
  async receive(m2) {
    if (m2.sessionResumptionUpdate?.resumable && m2.sessionResumptionUpdate.newHandle) this.handle = m2.sessionResumptionUpdate.newHandle;
    const u = m2.usageMetadata;
    if (u?.totalTokenCount) this.emit("usage", { model: this.model, input: u.promptTokenCount || 0, output: u.responseTokenCount ?? Math.max(0, u.totalTokenCount - (u.promptTokenCount || 0)), cached: u.cachedContentTokenCount || 0 });
    const c = m2.serverContent;
    if (c) {
      if (c.interrupted) {
        this.emit("interrupted");
      }
      if (c.inputTranscription?.text) this.talkedAt = Date.now();
      if (c.inputTranscription?.text) this.emit("text", { role: "user", delta: c.inputTranscription.text });
      if (c.outputTranscription?.text) this.emit("text", { role: "anansi", delta: c.outputTranscription.text });
      for (const p of c.modelTurn?.parts || []) if (p.inlineData?.data) this.emit("audio", p.inlineData.data);
      if (c.turnComplete) {
        this.emit("turn");
        if (!this.working) this.emit("status", "ready");
      }
    }
    for (const id of m2.toolCallCancellation?.ids || []) this.cancelled.add(id);
    if (m2.toolCall?.functionCalls?.length) await this.act(m2.toolCall.functionCalls);
  }
  async act(calls) {
    this.working = true;
    const session2 = this.session;
    try {
      // Nothing is done before it is clear that the person was speaking to Athena.
      if (this.allowed && !await this.allowed()) return;
      this.emit("status", "working");
      for (const call of calls) {
        if (this.cancelled.delete(call.id)) continue;
        const job = this.delegates && call.name === "do_on_screen";
        if (!job) this.emit("action", { tool: call.name, args: call.args });
        const r2 = job ? await this.pass(call) : await this.computer.run(call.name, call.args, (x2, y, n, closeup) => this.toScreen(x2, y, n, closeup));
        if (this.closed) return;
        if (r2.image) await this.sendFrame(r2.image.data);
        else if (!job && !r2.stopped && CHANGES_SCREEN.has(call.name) && (!r2.words || this.thinking !== "LOW")) {
          const picture = this.sendFrame().catch(() => {
          });
          if (r2.unread || Date.now() - this.lastFrameAt >= FRAME_GAP_MS) await picture;
        }
        const gone = this.cancelled.delete(call.id) || session2 !== this.session;
        // The job went on although Gemini dropped the call, for example because of a noise. The person still hears how it went.
        if (gone && job && this.open) this.session.sendRealtimeInput({ text: `[From the worker, not the person] The job is over. ${r2.error || r2.result} Tell the person in one short sentence.` });
        if (gone) continue;
        session2.sendToolResponse({ functionResponses: [{ id: call.id, name: call.name, response: r2.error ? { error: r2.error } : { result: r2.result } }] });
      }
    } finally {
      this.working = false;
      this.emit("status", "ready");
    }
  }
  // Hands a job to the worker that sees and clicks better.
  async pass(call) {
    const stop = this.job = new AbortController();
    try {
      return { result: String(await this.hands(call.args || {}, stop.signal) || "Done.") };
    } catch (e2) {
      return { error: e2?.message || String(e2) };
    } finally {
      this.job = null;
    }
  }
  toScreen(x2, y, n, closeup) {
    const b = (closeup || this.screen.place(n)).bounds;
    return { x: b.x + Math.min(1e3, Math.max(0, x2)) / 1e3 * b.width, y: b.y + Math.min(1e3, Math.max(0, y)) / 1e3 * b.height };
  }
  fromScreen(x2, y) {
    const { bounds: b, n } = this.screen.placeAt(x2, y);
    return { x: Math.round((x2 - b.x) / b.width * 1e3), y: Math.round((y - b.y) / b.height * 1e3), display: n };
  }
  async sendFrame(data) {
    const wait = this.lastFrameAt + FRAME_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r2) => setTimeout(r2, wait));
    if (this.closed || !this.open) return;
    this.lastFrameAt = Date.now();
    data ||= (await this.screen.look()).data;
    if (!this.closed && this.open) this.session.sendRealtimeInput({ video: { data, mimeType: "image/jpeg" } });
  }
  // The steady stream of the screen. Skipped while acting, so the picture after each action goes through at once.
  frame(data) {
    if (!this.voice || this.attending && !this.attending()) return false;
    if (this.openMic && Date.now() - (this.talkedAt || 0) > TALKING_GAP_MS) return false;
    const gap = Date.now() - (this.talkedAt || 0) < TALKING_MS ? TALKING_GAP_MS : QUIET_GAP_MS;
    if (!this.open || this.closed || this.working || Date.now() - this.lastFrameAt < gap) return false;
    this.lastFrameAt = Date.now();
    this.session.sendRealtimeInput({ video: { data, mimeType: "image/jpeg" } });
    return true;
  }
  // Called with the loudness of the microphone. When the person starts to talk, Gemini gets a fresh picture first.
  level(v) {
    if (!this.voice || v < VOICE_LEVEL || this.closed || !this.open) return;
    const quiet = Date.now() - (this.talkedAt || 0) > TALKING_GAP_MS;
    this.talkedAt = Date.now();
    if (quiet && !this.working && Date.now() - this.lastFrameAt > TALKING_GAP_MS) this.sendFrame().catch(() => {
    });
  }
  // While a job runs, sounds in the room must not break it off. "Athena, stop" is heard by the name instead.
  audio(data) {
    if (data && this.open && !this.closed && !(this.working && this.delegates)) this.session.sendRealtimeInput({ audio: { data, mimeType: "audio/pcm;rate=16000" } });
  }
  audioPaused() {
    if (this.open && !this.closed) this.session.sendRealtimeInput({ audioStreamEnd: true });
  }
  async send(text) {
    if (!this.open || this.closed) throw new Error("Athena is not connected");
    this.emit("status", "thinking");
    let words = "";
    if (!this.working) [words] = await Promise.all([this.computer.brief().catch(() => ""), this.sendFrame().catch(() => {
    })]);
    if (this.closed || !this.open) return;
    const recap = this.recap?.length ? `Earlier in this conversation:
${this.recap.join("\n")}

New request: ` : "";
    this.recap = null;
    this.session.sendRealtimeInput({ text: `${recap}${text}${words ? `

${words}` : ""}` });
  }
  stop() {
    this.closed = true;
    this.open = false;
    this.job?.abort();
    try {
      this.session?.close();
    } catch {
    }
  }
};
module.exports = { LiveEngine, PAUSE_MS };
