var { LIGHT: LIGHT2, EARS: EARS2, STRONG } = require('../models');
var { isGroq } = require('./client');
function toGeminiSchema(s2) {
  const out = { type: s2.type.toUpperCase() };
  if (s2.description) out.description = s2.description;
  if (s2.enum) out.enum = s2.enum;
  if (s2.items) out.items = toGeminiSchema(s2.items);
  if (s2.properties && Object.keys(s2.properties).length) out.properties = Object.fromEntries(Object.entries(s2.properties).map(([k, v]) => [k, toGeminiSchema(v)]));
  if (s2.required?.length) out.required = s2.required;
  return out;
}
var tooBig = (e2) => !!e2?.groq && (e2.status === 413 || /request too large/i.test(String(e2.message)));
var limited = (e2) => tooBig(e2) || e2?.status === 429 || e2?.code === 429 || /quota|rate.?limit|resource_exhausted/i.test(String(e2?.message || e2));
var busy = (e2) => [500, 502, 503, 504].includes(e2?.status) || /unavailable|overloaded|high demand|timed? ?out/i.test(String(e2?.message || e2));
var missing = (e2) => e2?.status === 404 || /is not found|not supported for/i.test(String(e2?.message || e2));
var choice2 = { switching: true };
var restUntil = /* @__PURE__ */ new Map();
var resting2 = (m2) => (restUntil.get(m2) || 0) > Date.now();
function waitOf(e2) {
  if (e2?.wait) return e2.wait;
  const m2 = /(?:retry(?:Delay|\s+in)|try again in)\W+(?:(\d+)m)?(\d+(?:\.\d+)?)\s*s/i.exec(String(e2?.message || e2));
  return m2 ? Number(m2[1] || 0) * 60 + Number(m2[2]) : 0;
}
function restFor(e2) {
  const text = String(e2?.message || e2);
  if (missing(e2)) return 60 * 6e4;
  if (limited(e2) && /per.?day|limit: 0\b/i.test(text)) return 60 * 6e4;
  if (tooBig(e2)) return 10 * 6e4;
  const said = waitOf(e2);
  return said ? Math.min(600, Math.max(5, said + 1)) * 1e3 : 6e4;
}
var rest2 = (m2, e2) => restUntil.set(m2, Date.now() + restFor(e2));
var wakeModels2 = () => restUntil.clear();
var withoutNotes = (contents) => Array.isArray(contents) ? contents.map((c) => ({ ...c, parts: c.parts?.map((p) => p.thoughtSignature ? { ...p, thoughtSignature: "skip_thought_signature_validator" } : p) })) : contents;
var suited = (config, m2) => {
  if (!config.thinkingConfig || isGroq(m2) || /gemini-(?:[3-9]|\d\d)/.test(m2)) return config;
  const { thinkingConfig, ...others } = config;
  return others;
};
var pauseFor = (ms, signal) => new Promise((done) => {
  const t2 = setTimeout(done, ms);
  signal?.addEventListener("abort", () => {
    clearTimeout(t2);
    done();
  }, { once: true });
});
async function generate(ai, { model, config = {}, ...params }, { chosen = model, midway = false, pause = 1200, tryFor = 4e4, small = true } = {}) {
  const all = [.../* @__PURE__ */ new Set([model, chosen, ...model === LIGHT2 ? [EARS2] : STRONG, ...small || chosen === LIGHT2 ? [LIGHT2] : []])].filter((m2) => m2 === model || !ai.has || ai.has(m2));
  const order = choice2.switching ? [...all.filter((m2) => !resting2(m2)), ...all.filter(resting2)] : [model];
  let first, own;
  for (const m2 of order) {
    let { contents } = params;
    for (let tries = m2 !== model || resting2(m2) ? 1 : midway ? 3 : 2; tries > 0; tries--) {
      const time = AbortSignal.timeout(tryFor);
      try {
        const res = await ai.models.generateContent({ ...params, contents, model: m2, config: { ...suited(config, m2), abortSignal: config.abortSignal ? AbortSignal.any([time, config.abortSignal]) : time } });
        restUntil.delete(m2);
        if (res) res.answeredBy = m2;
        return res;
      } catch (e2) {
        if (config.abortSignal?.aborted) throw e2;
        const error = time.aborted ? Object.assign(new Error(`${isGroq(m2) ? "Groq" : "Gemini"} timed out`), { status: 504, groq: isGroq(m2) }) : e2;
        const wait = error.groq && m2 === model && tries > 1 && error.status === 429 ? waitOf(error) : 0;
        if (wait && wait <= (order.length > 1 ? 15 : 65)) {
          await pauseFor(wait * 1e3 + 200, config.abortSignal);
          continue;
        }
        if (/signature/i.test(String(e2?.message)) && contents === params.contents && Array.isArray(contents)) {
          contents = withoutNotes(contents);
          tries++;
          continue;
        }
        const passing = limited(error) || busy(error) || missing(error);
        if (m2 === model && !passing) throw error;
        if (m2 === model) own = error;
        first ||= error;
        if (tries > 1 && busy(error) && !limited(error) && !time.aborted) {
          await new Promise((r2) => setTimeout(r2, midway ? pause * 2 : pause));
          continue;
        }
        if (passing) rest2(m2, error);
        break;
      }
    }
  }
  throw own || first;
}
function friendlyError2(e2) {
  const text = String(e2?.message || e2);
  const status2 = e2?.status || e2?.code;
  const who = e2?.groq ? "Groq" : "Gemini";
  let message = text.length > 300 ? text.slice(0, 300) + "\u2026" : text;
  if (/api[ _-]?key|unauthenticated|x-api-key|authentication/i.test(text) || status2 === 401) message = `The ${who} key was not accepted. Check it in Settings.`;
  else if (tooBig(e2)) {
    const n = /limit:?\s*(\d+)/i.exec(text)?.[1];
    message = `Your Groq plan allows ${n ? `only ${Number(n).toLocaleString("en-US")}` : "too few"} tokens a minute, and one look at your screen with Anansi's tools needs more. Groq's paid Developer plan allows more, or pick Gemini in Settings.`;
  } else if (e2?.groq && limited(e2)) message = /per day|\(?[RT]PD\)?/i.test(text) ? "Your Groq key has used up its allowance for today." : "Your Groq key has reached its limit for this minute. Wait a minute and try again.";
  else if (limited(e2)) {
    message = /per.?day/i.test(text) ? "Your Gemini key has used up its requests for today. They come back at midnight Pacific time." : /prepa|credit|spend|deplet/i.test(text) ? "Your Gemini account is out of credit or at its spending cap. Check it in Google AI Studio." : "Your Gemini key has reached one of its limits. Wait a minute and try again.";
    if (/free.?tier|set up billing/i.test(text)) message += " It is on Google's free plan, which has low limits.";
  } else if (busy(e2)) message = `${e2?.groq ? "Groq" : "Google's Gemini"} is overloaded right now. Try again in a minute.`;
  else if (status2 === 404 || /not found|not supported for/i.test(text)) message = `This AI model is not available to your account. Change the model in Settings. (${text.slice(0, 140)})`;
  else if (/ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|fetch failed|Connection error/i.test(text)) message = "Anansi cannot reach the AI service. Check your internet connection.";
  const err = new Error(message);
  err.status = status2;
  err.limited = limited(e2);
  err.missing = missing(e2);
  err.raw = text.replace(/\s+/g, " ").slice(0, 700);
  return err;
}
module.exports = { toGeminiSchema, friendlyError: friendlyError2, generate, wakeModels: wakeModels2, choice: choice2 };
