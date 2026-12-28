var fs3 = require("node:fs");
var os = require("node:os");
var path2 = require("node:path");
var { execFile } = require("node:child_process");
var { sleep: sleep2 } = require('./native');
var PAGE = `<title>Athena practice window</title><style>body{margin:0;background:#1240c8;color:#fff;font:20px Segoe UI}button,input,textarea{position:absolute;font-size:20px;box-sizing:border-box}button,input{width:240px;height:70px}</style>
<p style="position:absolute;left:60px;top:40px">Athena is testing itself. Please do not use the mouse or keyboard.</p>
<button style="left:60px;top:220px" onclick="hits.push('green')">Green button</button><button style="left:340px;top:220px" onclick="hits.push('red')">Red button</button>
<input style="left:60px;top:340px" aria-label="City" id="city"><input style="left:340px;top:340px" aria-label="Country" id="country">
<textarea style="left:60px;top:460px;width:520px;height:120px" aria-label="Essay" id="essay"></textarea><script>window.hits=[]</script>`;
var FACT = "This space is the own memory of Athena, the person's desktop assistant.";
async function onlineTest2({ BrowserWindow: BrowserWindow2, screen: screen2, native: native2, reportFile, ask: ask2, talk, end, use, state, lookup: lookup2, longTerm: longTerm2, lessons: lessons2, chats: chats2, digest: digest2, memory: memory2 }) {
  const results = [];
  let out = "";
  const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).toLowerCase();
  const step = async (name, fn) => {
    if (only && !name.toLowerCase().includes(only)) return;
    if (out && !/supermemory/i.test(name)) {
      results.push({ name, ok: false, skipped: true, detail: `Not tried: ${out}` });
      return;
    }
    const t2 = Date.now();
    state.reset();
    try {
      results.push({ name, ok: true, detail: await fn(), ms: Date.now() - t2 });
    } catch (e2) {
      results.push({ name, ok: false, detail: String(e2.message).slice(0, 500), raw: [e2.raw, ...state.raw].filter(Boolean).slice(0, 3), ms: Date.now() - t2 });
      if (e2.limited && !name.startsWith("Spoken")) out = e2.message;
    }
  };
  const need = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  const win = new BrowserWindow2({ ...screen2.getPrimaryDisplay().workArea, title: "Athena practice window" });
  await win.loadURL("data:text/html," + encodeURIComponent(PAGE));
  const js = (code) => win.webContents.executeJavaScript(code);
  const front = async () => {
    const w = native2.windows().find((x2) => x2.title === "Athena practice window");
    if (w) native2.focus(w.hwnd);
    win.focus();
    await sleep2(500);
    need(/^Athena practice/.test(native2.foreground()?.title || ""), "Stopped, because the person is using the computer");
  };
  const finished = async (ms = 9e4) => {
    const stop = Date.now() + ms;
    let since = Date.now();
    await sleep2(500);
    while (Date.now() - since < 2e3) {
      if (!["ready", "off"].includes(state.status())) since = Date.now();
      if (Date.now() > stop) {
        end();
        throw new Error(`Not finished after ${ms / 1e3} s`);
      }
      await sleep2(100);
    }
    if (state.problems.length) throw Object.assign(new Error(`Athena said: ${state.problems.join(" / ")}`), { limited: /limit|used up|out of credit/i.test(state.problems.join()) });
  };
  const say2 = async (text) => {
    state.reset();
    await front();
    const t2 = Date.now();
    await ask2(text);
    await finished();
    need(state.usedAi(), "It was done without the AI");
    return ((Date.now() - t2 - 2e3) / 1e3).toFixed(1);
  };
  const clear = () => js('hits.length = 0; city.value = ""; country.value = ""');
  await step("Gemini accepts the key", async () => {
    const a = JSON.parse(await lookup2.think("Answer with JSON.", "What is 2 + 3?", { type: "OBJECT", properties: { sum: { type: "INTEGER" } }, required: ["sum"] }));
    need(a.sum === 5, `It answered ${JSON.stringify(a)}`);
    return "yes";
  });
  for (const [kind, name] of [["gemini-live", "Gemini Live"], ["gemini", "Gemini step by step"]]) {
    await step(`${name} types and clicks`, async () => {
      use(kind);
      await clear();
      const s2 = await say2("On the page in front of me, put Lisbon in the box for the city and Portugal in the one for the country. After that press the green one.");
      const got = await js("({ city: city.value, country: country.value, hits })");
      need(got.city === "Lisbon" && got.country === "Portugal" && got.hits.join() === "green", `The page has ${JSON.stringify(got)}`);
      return `${s2} s`;
    });
    await step(`${name} edits text without retyping it`, async () => {
      use(kind);
      await js('essay.value = "Rome was founded long ago. It grew into an empire."; window.least = 1e9; essay.oninput = () => { least = Math.min(least, essay.value.length); }; true');
      const s2 = await say2("In my essay on this page, add the word quickly after the word grew.");
      const got = await js("({ text: essay.value, least })");
      need(got.text === "Rome was founded long ago. It grew quickly into an empire." && got.least >= 48, `The essay says "${got.text}", shortest ${got.least}`);
      return `${s2} s`;
    });
    end();
  }
  await step("A correction becomes a lesson and is followed", async () => {
    use("gemini-live");
    await clear();
    await say2("Press the finish button on this page.");
    await say2("No, that was wrong. When I say the finish button I always mean the red one. Remember that for next time.");
    const known2 = [...lessons2.list.map((l) => `${l.when}: ${l.lesson}`), ...memory2.list.map((f3) => f3.text)];
    need(lessons2.list.some((l) => /red/i.test(l.lesson)), `Lessons and facts: ${known2.join(" | ") || "none"}`);
    end();
    chats2.fresh();
    await clear();
    await say2("Press the finish button on this page.");
    const hits = await js("hits");
    need(hits.length && hits.every((h2) => h2 === "red"), `In a new chat it pressed: ${hits.join() || "nothing"}`);
    return known2.join(" | ");
  });
  await step("Spoken words are understood", async () => {
    end();
    await clear();
    state.reset();
    await front();
    const wav = path2.join(os.tmpdir(), `anansi-practice-${process.pid}.wav`);
    const code = `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $f = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono); $s.SetOutputToWaveFile('${wav}', $f); $s.Speak('Athena, press the green button on this page.'); $s.Dispose()`;
    await new Promise((ok, no) => execFile("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", code], { windowsHide: true, timeout: 3e4 }, (e2) => e2 ? no(e2) : ok()));
    const sound = fs3.readFileSync(wav).subarray(44);
    fs3.rmSync(wav, { force: true });
    const t2 = Date.now();
    await talk(sound);
    let hits = [];
    for (let i2 = 0; i2 < 40 && !hits.length && !state.problems.length; i2++) {
      await sleep2(500);
      hits = await js("hits");
    }
    await finished(6e4);
    hits = await js("hits");
    need(hits.join() === "green", `Heard "${state.heard()}", pressed ${hits.join() || "nothing"}`);
    return `heard "${state.heard().trim()}", ${((Date.now() - t2 - 2e3) / 1e3).toFixed(1)} s with the talking`;
  });
  end();
  await step("Details of a chat are noted", async () => {
    chats2.fresh();
    for (const [person, anansi] of [["Can you help me plan my essay about ancient Rome? It is due on January 8.", "Yes. Start with an outline."], ["I decided to write it about the aqueducts.", "Good choice."]]) {
      chats2.hear({ role: "user", delta: person, whole: true });
      chats2.hear({ role: "anansi", delta: anansi, whole: true });
      chats2.turn();
    }
    await digest2.run({ now: Date.now() + 6e5 });
    const noted = memory2.noted.map((f3) => f3.text);
    need(noted.some((n) => /aqueduct/i.test(n)) && noted.some((n) => /january 8|01-08|8 january/i.test(n)), `Noted: ${noted.join(" | ") || "nothing"}`);
    return noted.join(" | ");
  });
  await step("Web answers have sources", async () => {
    const r2 = await lookup2.answer("What is the capital of Australia?");
    need(/Canberra/.test(r2.text) && r2.sources.length, `${r2.text.slice(0, 100)} (${r2.sources.length} sources)`);
    return `${r2.sources.length} sources`;
  });
  await step("Supermemory keeps and finds things in its own space", async () => {
    need(longTerm2.app, "Not connected: the person has not signed in to Supermemory in Athena yet");
    const there = async () => /own memory of Athena|Athena's own memory|desktop assistant/i.test(await longTerm2.call("search_memory", { query: "Athena's own memory", namespace: longTerm2.space, searchMode: "memories", limit: 5 }));
    if (await there()) return "was already there from before";
    longTerm2.put(FACT);
    for (let i2 = 0; i2 < 100 && (longTerm2.busy || longTerm2.data.out.length) && !longTerm2.problem; i2++) await sleep2(200);
    need(longTerm2.has(FACT), `Not saved: ${longTerm2.problem}`);
    const t2 = Date.now();
    while (Date.now() - t2 < 18e4) {
      if (await there()) return `saved, and found again after ${Math.round((Date.now() - t2) / 1e3)} s`;
      await sleep2(1e4);
    }
    throw new Error("Saved, but not found by a search within 3 minutes");
  });
  const report = { ok: results.every((r2) => r2.ok), results };
  fs3.writeFileSync(reportFile, JSON.stringify(report, null, 2));
  return report;
}
module.exports = { onlineTest: onlineTest2 };
