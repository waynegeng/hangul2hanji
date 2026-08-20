// 冒烟测试：mock chrome + fetch，验证 background.js 的 LLM 管道
let messageHandler = null;

global.importScripts = () => {}; // background 顶部加载 converter，Node 下跳过
global.chrome = {
  runtime: {
    onInstalled: { addListener: () => {} },
    onMessage: { addListener: (fn) => { messageHandler = fn; } },
    getURL: (p) => p,
  },
  storage: {
    local: {
      get: async (defaults) => ({
        ...defaults,
        engine: "llm",
        apiKey: "test-key",
        model: "test-model",
        displayMode: "replace",
      }),
      set: async () => {},
    },
  },
};

require("../background.js");

global.fetch = async (url, opts) => {
  const body = JSON.parse(opts.body);
  console.log("URL:", url);
  console.log("MODEL:", body.model);
  console.log("AUTH:", opts.headers.Authorization);
  console.log("SYSTEM RULES:", body.messages[0].content.split("\n").slice(4, 7).join(" | "));
  const converted = body.messages[1].content
    .split("__H2H_SEP__")
    .map((seg) => seg.replace(/한국/g, "韓國").replace(/사용/g, "使用"))
    .join("__H2H_SEP__");
  return { ok: true, json: async () => ({ choices: [{ message: { content: converted } }] }) };
};

(async () => {
  const resp = await new Promise((resolve) => {
    messageHandler({ type: "CONVERT", chunks: ["한국을 사용합니다", "한국"] }, null, resolve);
  });
  console.log("RESULT:", JSON.stringify(resp));
  if (!resp.ok) throw new Error("convert failed");
  const [a, b] = resp.results.map((r) => r.text);
  if (a !== "韓國을 使用합니다" || b !== "韓國") {
    throw new Error(`unexpected output: "${a}" / "${b}"`);
  }
  console.log("SMOKE TEST PASSED");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
