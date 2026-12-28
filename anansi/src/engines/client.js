var isGroq = (id) => !/^(?:models\/)?gemini-/.test(id);
var sees = (id) => /qwen3\.[6-9]|muse-spark|vision|-vl\b|llama-4/i.test(id);
var MOST_PICTURES = 3;
var BLIND = "\n\nYou cannot see pictures, so nobody can show you the screen. Work from the words of the window, read_window and list_controls, and click controls by their number or name instead of a position. If something can only be done by seeing it, say so.";
var lower2 = (s2) => Array.isArray(s2) ? s2.map(lower2) : s2 && typeof s2 === "object" ? Object.fromEntries(Object.entries(s2).map(([k, v]) => [k, k === "type" && typeof v === "string" ? v.toLowerCase() : lower2(v)])) : s2;
function toGroq({ model, contents, config = {} }) {
  const eyes2 = sees(model);
  let left = MOST_PICTURES;
  const messages = [];
  let calls = [];
  let n = 0;
  const list = Array.isArray(contents) ? contents : [{ role: "user", parts: [{ text: String(contents) }] }];
  const kept = /* @__PURE__ */ new Set();
  for (const p of list.flatMap((c) => c.parts || []).reverse()) if (eyes2 && p.inlineData && left > 0) {
    kept.add(p);
    left--;
  }
  for (const c of list) {
    const parts = (c.parts || []).filter((p) => !p.thought);
    if (c.role === "model") {
      calls = parts.filter((p) => p.functionCall).map((p) => ({ id: p.functionCall.id || `call_${++n}`, name: p.functionCall.name, args: p.functionCall.args || {} }));
      messages.push({ role: "assistant", content: parts.map((p) => p.text || "").join(""), ...calls.length ? { tool_calls: calls.map((f3) => ({ id: f3.id, type: "function", function: { name: f3.name, arguments: JSON.stringify(f3.args) } })) } : {} });
      continue;
    }
    const rest2 = [];
    for (const p of parts) {
      if (p.functionResponse) {
        const { id, name, response } = p.functionResponse;
        const at = Math.max(0, calls.findIndex((f3) => id ? f3.id === id : f3.name === name));
        const call = calls.splice(at, 1)[0];
        messages.push({ role: "tool", tool_call_id: call?.id || id, name, content: typeof response?.result === "string" ? response.result : JSON.stringify(response) });
      } else if (p.inlineData) rest2.push(kept.has(p) ? { type: "image_url", image_url: { url: `data:${p.inlineData.mimeType};base64,${p.inlineData.data}` } } : { type: "text", text: "(A picture was here.)" });
      else if (p.text) rest2.push({ type: "text", text: p.text });
    }
    if (rest2.length) messages.push({ role: "user", content: rest2.every((r2) => r2.type === "text") ? rest2.map((r2) => r2.text).join("\n\n") : rest2 });
  }
  const tools = (config.tools || []).flatMap((t2) => t2.functionDeclarations || []).map((f3) => ({ type: "function", function: { name: f3.name, description: f3.description, parameters: lower2(f3.parameters) } }));
  let system = config.systemInstruction || "";
  if (tools.length && !eyes2) system += BLIND;
  if (config.responseSchema) system += `

Reply with only JSON of this shape, nothing before or after it: ${JSON.stringify(lower2(config.responseSchema))}`;
  const level = (config.thinkingConfig?.thinkingLevel || "LOW").toLowerCase();
  return {
    model,
    messages: [...system ? [{ role: "system", content: system }] : [], ...messages],
    ...tools.length ? { tools } : {},
    // Groq gives only 1,024 tokens unless it is asked for more.
    max_completion_tokens: level === "high" ? 8192 : 4096,
    .../qwen3/.test(model) ? { reasoning_effort: level, reasoning_format: "hidden" } : /gpt-oss/.test(model) ? { reasoning_effort: level, include_reasoning: false } : {}
  };
}
function fromGroq(d, json) {
  const choice2 = d.choices?.[0];
  const m2 = choice2?.message || {};
  let text = String(m2.content || "").replace(/^\s*<think>[\s\S]*?<\/think>\s*/, "");
  if (json) text = text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "");
  const parts = text ? [{ text }] : [];
  for (const c of m2.tool_calls || []) {
    let args, bad;
    try {
      args = JSON.parse(c.function.arguments || "{}") || {};
    } catch {
      args = {};
      bad = true;
    }
    parts.push({ functionCall: { id: c.id, name: c.function.name, args, ...bad ? { bad } : {} } });
  }
  const u = d.usage || {};
  return { candidates: [{ content: { role: "model", parts }, finishReason: choice2?.finish_reason }], usageMetadata: { promptTokenCount: u.prompt_tokens || 0, candidatesTokenCount: u.completion_tokens || 0, cachedContentTokenCount: u.prompt_tokens_details?.cached_tokens || 0 } };
}
var GROQ = "https://api.groq.com/openai/v1";
async function groqFetch(path2, { key, base, body, signal }) {
  const res = await fetch(`${base || GROQ}${path2}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${key}`, "user-agent": "Athena", ...body ? { "content-type": "application/json" } : {} }, body: body && JSON.stringify(body), redirect: "error", signal });
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  const wait = Number(res.headers.get("retry-after"));
  const error = data.error || {};
  throw Object.assign(new Error(`${error.message || `Groq answered ${res.status}`}`), { status: res.status, groq: true, kind: error.code || "", ...wait ? { wait } : {} });
}
function client({ apiKey, baseUrl, groqKey, groqUrl }) {
  let google;
  const gemini = () => {
    if (!google) {
      const { GoogleGenAI } = require('@google/genai');
      google = new GoogleGenAI({ apiKey, ...baseUrl ? { httpOptions: { baseUrl } } : {} });
    }
    return google;
  };
  const forGemini = (contents) => Array.isArray(contents) ? contents.map((c) => c.parts?.some((p) => p.functionCall?.id && c.groq) ? { role: c.role, parts: c.parts.map((p) => {
    if (!p.functionCall) return p;
    const { bad, ...functionCall } = p.functionCall;
    return { functionCall, thoughtSignature: "skip_thought_signature_validator" };
  }) } : c.groq ? { role: c.role, parts: c.parts } : c) : contents;
  return {
    has: (id) => !!(isGroq(id) ? groqKey : apiKey),
    models: {
      async generateContent(q) {
        if (!isGroq(q.model)) return gemini().models.generateContent({ ...q, contents: forGemini(q.contents) });
        if (!groqKey) throw Object.assign(new Error("The API key for Groq is missing"), { status: 401, groq: true });
        const body = toGroq(q);
        const go = () => groqFetch("/chat/completions", { key: groqKey, base: groqUrl, body, signal: q.config?.abortSignal });
        let d;
        try {
          d = await go();
        } catch (e2) {
          if (e2.kind !== "tool_use_failed") throw e2;
          d = await go();
        }
        const res = fromGroq(d, !!q.config?.responseSchema);
        res.candidates[0].content.groq = true;
        return res;
      }
    }
  };
}
module.exports = { client, isGroq, sees, groqFetch, toGroq };
