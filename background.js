"use strict";

importScripts("lib/converter.js");

const DEFAULT_SETTINGS = {
  enabled: true,
  engine: "local", // local | llm
  apiKey: "",
  baseUrl: "https://api.openai.com/v1",
  model: "chat-latest",
  displayMode: "replace",
  chunkSize: 1200,
  maxConcurrent: 2,
};

// LLM 内存缓存：同一段文本不重复调 API
const cache = new Map();
const CACHE_MAX = 400;

// 词典懒加载：只在第一次需要本地转换时 fetch + 解析（约 6MB / 200ms）
let dictPromise = null;
let matcher = null;

function getMatcher() {
  if (matcher) return Promise.resolve(matcher);
  if (!dictPromise) {
    dictPromise = fetch(chrome.runtime.getURL("data/h2h-dict.json"))
      .then((r) => r.json())
      .then((entries) => {
        matcher = buildMatcher(entries);
        return matcher;
      })
      .catch((e) => {
        dictPromise = null;
        throw e;
      });
  }
  return dictPromise;
}

chrome.runtime.onInstalled.addListener(async () => {
  const current = await chrome.storage.local.get(DEFAULT_SETTINGS);
  await chrome.storage.local.set(current);
});

function buildSystemPrompt(displayMode) {
  const annotateRule =
    displayMode === "annotate"
      ? "\n7. After each converted Hanja word, immediately append its Hangul reading in parentheses, e.g. 韓國(한국) 使用(사용)."
      : "";
  return [
    "You convert modern Korean text written entirely in Hangul into 국한문혼용 (Hanja-Hangul mixed script), the traditional Korean writing style.",
    "",
    "Rules:",
    "1. Convert Sino-Korean words (한자어) into the correct Hanja characters, e.g. 한국 → 韓國, 사용 → 使用, 방법 → 方法.",
    "2. Keep grammatical particles (조사), verb endings (어미), native Korean words (고유어), numbers, and loanwords (외래어) in Hangul.",
    "3. Choose the Hanja that fits the context; when the same reading has multiple Hanja, use the form found in the standard Korean dictionary for that word.",
    "4. Preserve punctuation, spaces, line breaks, digits, Latin letters, URLs, and the separator token __H2H_SEP__ exactly.",
    "5. The input may contain several text segments joined by the token __H2H_SEP__. Keep every segment in the same order; never merge, drop, or reorder segments.",
    "6. Output only the converted text. No explanations, no markdown, no surrounding quotes.",
    annotateRule,
  ]
    .filter(Boolean)
    .join("\n");
}

async function callLLM(text, settings, systemOverride) {
  if (!settings.apiKey) throw new Error("NO_KEY");
  const system = systemOverride ?? buildSystemPrompt(settings.displayMode);
  const cacheKey = `${settings.model}|${settings.displayMode}|${text}`;
  if (!systemOverride && cache.has(cacheKey)) return cache.get(cacheKey);

  const baseUrl = String(settings.baseUrl || DEFAULT_SETTINGS.baseUrl).replace(/\/+$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  try {
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.apiKey}`,
      },
      body: JSON.stringify({
        model: settings.model,
        temperature: 0,
        messages: [
          { role: "system", content: system },
          { role: "user", content: text },
        ],
      }),
      signal: controller.signal,
    });
    if (!resp.ok) throw await apiError(resp);
    const data = await resp.json();
    const out = data?.choices?.[0]?.message?.content;
    if (typeof out !== "string" || !out.trim()) throw new Error("EMPTY_RESPONSE");

    cache.set(cacheKey, out);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    return out;
  } finally {
    clearTimeout(timer);
  }
}

async function apiError(resp) {
  let detail = "";
  try {
    const data = await resp.json();
    detail = data?.error?.message || JSON.stringify(data).slice(0, 200);
  } catch {
    // 忽略解析失败
  }
  const messages = {
    400: "请求格式错误（400）",
    401: "API Key 无效（401）",
    403: "没有访问权限（403）",
    404: "接口或模型不存在（404）——请检查 Base URL 和模型名",
    429: "请求过于频繁或额度不足（429）",
  };
  return new Error(
    `${messages[resp.status] || `请求失败（${resp.status}）`}${detail ? `：${detail}` : ""}`
  );
}

async function convertLocal(chunks) {
  const m = await getMatcher();
  return chunks.map((text) => ({ ok: true, text: convertText(text, m) }));
}

async function convertWithLlm(chunks) {
  if (!chunks.length) return [];
  const settings = await chrome.storage.local.get(DEFAULT_SETTINGS);
  const concurrency = Math.max(1, Math.min(5, Number(settings.maxConcurrent) || 2));
  const results = new Array(chunks.length);
  let cursor = 0;

  const worker = async () => {
    while (cursor < chunks.length) {
      const i = cursor++;
      try {
        results[i] = { ok: true, text: await callLLM(chunks[i], settings) };
      } catch (e) {
        results[i] = { ok: false, error: e.message || String(e) };
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, chunks.length) }, worker));
  return results;
}

async function testConnection(settings) {
  const merged = { ...DEFAULT_SETTINGS, ...settings };
  const out = await callLLM(
    "只回复两个字母：OK",
    merged,
    "You are a helpful assistant. Reply with exactly two letters: OK"
  );
  return { ok: true, output: out };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== "object") return;
  if (msg.type === "LOCAL_CONVERT") {
    convertLocal(Array.isArray(msg.chunks) ? msg.chunks : [])
      .then((results) => sendResponse({ ok: true, results }))
      .catch((e) => sendResponse({ ok: false, error: e.message || String(e) }));
    return true;
  }
  if (msg.type === "CONVERT") {
    convertWithLlm(Array.isArray(msg.chunks) ? msg.chunks : [])
      .then((results) => sendResponse({ ok: true, results }))
      .catch((e) => sendResponse({ ok: false, error: e.message || String(e) }));
    return true;
  }
  if (msg.type === "TEST") {
    testConnection(msg.settings || {})
      .then(sendResponse)
      .catch((e) => sendResponse({ ok: false, error: e.message || String(e) }));
    return true;
  }
});
