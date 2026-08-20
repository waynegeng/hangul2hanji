(() => {
  "use strict";

  const SEP = "__H2H_SEP__";
  const HANGUL_RE = /[가-힣]/u;
  const SKIP_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION",
    "CODE", "PRE", "KBD", "SAMP", "VAR", "CANVAS", "SVG", "MATH", "IFRAME",
    "OBJECT", "EMBED", "VIDEO", "AUDIO", "TEMPLATE",
  ]);

  const DEFAULTS = {
    enabled: true,
    engine: "local",
    apiKey: "",
    baseUrl: "https://api.openai.com/v1",
    model: "chat-latest",
    displayMode: "replace",
    chunkSize: 1200,
    maxConcurrent: 2,
  };

  let settings = { ...DEFAULTS };
  let blocks = []; // 所有收集过的块，用于恢复原文
  const converted = new Set(); // 已转换的块 id
  const convertedContainers = new Set();
  let blockSeq = 0;
  let busy = false;
  let pendingEngine = null;
  let applying = false;
  let lastError = "";
  let convertedCount = 0;
  let debounce = null;
  let refined = false;

  init();

  async function init() {
    settings = await chrome.storage.local.get(DEFAULTS);
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      let changed = false;
      for (const [key, change] of Object.entries(changes)) {
        if (key in DEFAULTS && settings[key] !== change.newValue) {
          settings[key] = change.newValue;
          changed = true;
        }
      }
      if (changed) {
        restorePage();
        refined = false;
        if (settings.enabled) scheduleConvert(defaultEngine());
      }
    });
    observe();
    if (settings.enabled) scheduleConvert(defaultEngine());
  }

  function observe() {
    const target = document.body || document.documentElement;
    if (!target) return;
    new MutationObserver(() => {
      if (applying) return; // 忽略我们自己写回 DOM 引起的变更
      if (settings.enabled) scheduleLocalConvert();
    }).observe(target, { childList: true, subtree: true, characterData: true });
  }

  function defaultEngine() {
    return settings.engine === "llm" && settings.apiKey ? "llm" : "local";
  }

  function scheduleConvert(engine = "local") {
    clearTimeout(debounce);
    debounce = setTimeout(
      () => void convertPage(engine),
      engine === "llm" ? 800 : 200
    );
  }

  function hasConvertedAncestor(el) {
    for (let cur = el.parentElement; cur && cur !== document.documentElement; cur = cur.parentElement) {
      if (convertedContainers.has(cur)) return true;
    }
    return false;
  }

  function collectBlocks() {
    const found = [];
    const root = document.body || document.documentElement;
    if (!root) return found;
    const elements = [root, ...root.querySelectorAll("*")];

    const makeBlock = (container, nodes) => {
      const originals = nodes.map((n) => n.data);
      const joined = originals.join(SEP);
      if (!HANGUL_RE.test(joined)) return;
      found.push({ id: ++blockSeq, container, nodes, originals, joined });
    };

    const push = (container, nodes) => {
      if (!nodes.length) return;
      const max = Math.max(200, Number(settings.chunkSize) || 1200);
      const total = nodes.reduce((sum, n) => sum + n.data.length, 0);
      if (total <= max) {
        makeBlock(container, nodes);
        return;
      }
      let run = [];
      let len = 0;
      for (const node of nodes) {
        const cost = node.data.length;
        if (run.length && len + cost > max) {
          makeBlock(container, run);
          run = [];
          len = 0;
        }
        run.push(node);
        len += cost;
      }
      if (run.length) makeBlock(container, run);
    };

    for (const el of elements) {
      if (SKIP_TAGS.has(el.tagName)) continue;
      if (el.closest("[contenteditable], [hidden]")) continue;
      if (convertedContainers.has(el) || hasConvertedAncestor(el)) continue;
      const nodes = Array.from(el.childNodes).filter(
        (n) => n.nodeType === Node.TEXT_NODE && n.data.trim() !== ""
      );
      if (!nodes.length) continue;
      if (!nodes.some((n) => HANGUL_RE.test(n.data))) continue;
      push(el, nodes);
    }
    return found;
  }

  async function convertPage(engine) {
    if (busy) {
      pendingEngine = engine;
      return;
    }
    if (!settings.enabled) return;

    busy = true;
    try {
      let needLocalFallback = false;
      const fresh = collectBlocks();
      if (!fresh.length) return;
      blocks.push(...fresh);

      const msgType = engine === "llm" ? "CONVERT" : "LOCAL_CONVERT";
      if (engine === "llm" && !settings.apiKey) {
        lastError = "NO_KEY";
        return;
      }

      const resp = await chrome.runtime.sendMessage({
        type: msgType,
        chunks: fresh.map((b) => b.joined),
      });
      if (!resp || !resp.ok) {
        lastError = resp?.error || "UNKNOWN";
        if (engine === "local") refined = false;
        return;
      }

      applying = true;
      try {
        let llmFailed = false;
        for (let i = 0; i < fresh.length; i++) {
          const block = fresh[i];
          const r = resp.results?.[i];
          if (!r.ok) {
            lastError = r.error;
            if (engine === "llm") llmFailed = true;
            continue;
          }
          const parts = r.text.split(SEP);
          const applied =
            parts.length === block.nodes.length && applyBlock(block, parts);
          if (!applied && engine === "llm") {
            await fallbackBlock(block); // LLM 改动了分隔符时逐节点兜底
          }
        }
        if (engine === "llm") {
          refined = !llmFailed;
          if (llmFailed) needLocalFallback = true; // 失败则退回本地覆盖
        }
      } finally {
        applying = false;
      }
    } catch (e) {
      lastError = e?.message || String(e);
    } finally {
      busy = false;
      if (needLocalFallback) {
        needLocalFallback = false;
        scheduleConvert("local");
        return;
      }
      if (pendingEngine) {
        const next = pendingEngine;
        pendingEngine = null;
        scheduleConvert(next);
      }
    }
  }

  function applyBlock(block, parts) {
    // 模型吞掉了某段原文（空段）时视为失败
    for (let i = 0; i < block.nodes.length; i++) {
      if (!parts[i].trim() && block.originals[i].trim()) return false;
    }
    for (let i = 0; i < block.nodes.length; i++) {
      block.nodes[i].data = parts[i];
    }
    markConverted(block);
    return true;
  }

  async function fallbackBlock(block) {
    const resp = await chrome.runtime.sendMessage({
      type: "CONVERT",
      chunks: block.nodes.map((n) => n.data),
    });
    if (!resp || !resp.ok) {
      lastError = resp?.error || "UNKNOWN";
      return;
    }
    for (let i = 0; i < block.nodes.length; i++) {
      const r = resp.results[i];
      if (r.ok && r.text && r.text.trim()) block.nodes[i].data = r.text;
    }
    markConverted(block);
  }

  function markConverted(block) {
    converted.add(block.id);
    convertedContainers.add(block.container);
    convertedCount += block.nodes.length;
  }

  function restorePage() {
    applying = true;
    try {
      for (const block of blocks) {
        if (!converted.has(block.id)) continue;
        for (let i = 0; i < block.nodes.length; i++) {
          block.nodes[i].data = block.originals[i];
        }
        converted.delete(block.id);
        convertedContainers.delete(block.container);
      }
      convertedCount = 0;
      lastError = "";
    } finally {
      applying = false;
    }
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg !== "object") return;
    switch (msg.type) {
      case "PING":
        sendResponse({
          ok: true,
          enabled: settings.enabled,
          engine: settings.engine,
          busy,
          refined,
          convertedCount,
          error: lastError,
          model: settings.model,
          displayMode: settings.displayMode,
          hasKey: !!settings.apiKey,
        });
        break;
      case "CONVERT_NOW":
        lastError = "";
        convertPage("local").then(() =>
          sendResponse({ ok: true, convertedCount, error: lastError })
        );
        return true;
      case "REFINE":
        if (busy) {
          sendResponse({ ok: false, error: "BUSY" });
          break;
        }
        restorePage(); // 先还原原文，再用 LLM 从原文精修
        convertPage("llm").then(() =>
          sendResponse({ ok: true, convertedCount, refined, error: lastError })
        );
        return true;
      case "RESET_PAGE":
        restorePage();
        refined = false;
        sendResponse({ ok: true, convertedCount });
        break;
    }
  });
})();
