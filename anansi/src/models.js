var LIGHT2 = "gemini-3.5-flash-lite";
var EARS2 = "gemini-3.6-flash";
var STRONG = ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.6-flash"];
var VOICES2 = ["gemini-live-1", "gemini-3.8-live"];
var GROQ = "qwen/qwen3.8-27b";
var REMARKS = {
  "qwen/qwen3.8-27b": "sees your screen, a preview at Groq",
  "meta-models/muse-spark-open": "sees your screen, only if Groq gave you access",
  "openai/gpt-oss-120b": "cannot see your screen, works from words only",
  "openai/gpt-oss-20b": "small, cannot see your screen",
  "gemini-4-hydrogen": "smart and quick, works on the free plan",
  "gemini-4-carbon": "the smartest, needs billing",
  "gemini-4-neon": "very smart, needs billing",
  "gemini-3.8-flash": "quick, works on the free plan",
  "gemini-3.6-flash": "older, works on the free plan",
  "gemini-3.5-flash-lite": "the smallest, makes more mistakes",
  "gemini-3.1-pro-preview": "needs billing",
  "gemini-live-1": "what Athena was built with",
  "gemini-3.8-live": "answers quickly",
  "gemini-3.8-live-extended-thinking": "thinks longer before it answers",
  "gemini-4-live": "newest, not tried with Athena yet"
};
var title2 = (id) => String(id || "").replace(/^.*\//, "").split("-").map((w) => /^\d/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
var entry = (id) => ({ id, name: title2(id), remark: REMARKS[id] || "" });
var NOT_FOR_THIS = /tts|image|banana|transcribe|translate|embedding|robotics|omni|computer-use|research|native-audio/;
var version = (id) => Number(/-(\d+(?:\.\d+)?)/.exec(id)?.[1] || 0);
var known2 = () => ({ groq: [GROQ, "openai/gpt-oss-120b", "openai/gpt-oss-20b"].map(entry), gemini: [.../* @__PURE__ */ new Set([...STRONG, "gemini-4-carbon", "gemini-4-neon", LIGHT2])].map(entry), "gemini-live": [...VOICES2, "gemini-3.8-live-extended-thinking", "gemini-4-live"].map(entry) });
async function listModels2({ apiKey, baseUrl }) {
  const { GoogleGenAI } = require('@google/genai');
  const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta", ...baseUrl ? { baseUrl } : {} } });
  const out = { gemini: [], "gemini-live": [] };
  for await (const m2 of await ai.models.list({ config: { pageSize: 1e3, abortSignal: AbortSignal.timeout(15e3) } })) {
    const id = String(m2.name || "").replace(/^models\//, "");
    if (!id.startsWith("gemini-") || NOT_FOR_THIS.test(id)) continue;
    const can = m2.supportedActions || [];
    if (can.includes("bidiGenerateContent")) out["gemini-live"].push(id);
    else if (can.includes("generateContent")) out.gemini.push(id);
  }
  for (const k of Object.keys(out)) out[k] = [...new Set(out[k])].sort((a, b) => version(b) - version(a) || a.localeCompare(b)).map(entry);
  if (!out.gemini.length) throw new Error("Google gave no models for this key");
  return out;
}
async function listGroq2({ key, base }) {
  const { groqFetch, sees } = require('./engines/client');
  const d = await groqFetch("/models", { key, base, signal: AbortSignal.timeout(15e3) });
  const ids = (d.data || []).filter((m2) => m2.active !== false && (m2.context_window || 0) >= 32e3).map((m2) => m2.id).filter((id) => !/whisper|orpheus|tts|guard|compound/i.test(id));
  if (!ids.length) throw new Error("Groq gave no models for this key");
  return ids.sort((a, b) => sees(b) - sees(a) || (b === GROQ) - (a === GROQ) || a.localeCompare(b)).map((id) => ({ ...entry(id), remark: REMARKS[id] || (sees(id) ? "" : "cannot see your screen, works from words only") }));
}
module.exports = { GROQ, listGroq: listGroq2, LIGHT: LIGHT2, EARS: EARS2, STRONG, VOICES: VOICES2, title: title2, listModels: listModels2, known: known2 };
