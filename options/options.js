const FIELDS = ["engine", "apiKey", "baseUrl", "model", "displayMode", "chunkSize", "maxConcurrent"];
const DEFAULTS = {
  engine: "local",
  apiKey: "",
  baseUrl: "https://api.openai.com/v1",
  model: "chat-latest",
  displayMode: "replace",
  chunkSize: 1200,
  maxConcurrent: 2,
};
const $ = (id) => document.getElementById(id);

function readFields() {
  const s = {};
  for (const f of FIELDS) {
    const el = $(f);
    if (el) s[f] = el.value.trim();
  }
  s.chunkSize = Math.max(200, Math.min(5000, parseInt(s.chunkSize, 10) || 1200));
  s.maxConcurrent = Math.max(1, Math.min(5, parseInt(s.maxConcurrent, 10) || 2));
  return s;
}

function writeFields(s) {
  for (const f of FIELDS) {
    const el = $(f);
    if (el) el.value = s[f];
  }
}

function setStatus(text, kind) {
  const el = $("status");
  el.textContent = text;
  el.className = "status" + (kind ? ` ${kind}` : "");
}

async function requestApiOriginPermission(baseUrl) {
  try {
    const url = new URL(baseUrl);
    const pattern = `${url.origin}/*`;
    if (await chrome.permissions.contains({ origins: [pattern] })) return true;
    return await chrome.permissions.request({ origins: [pattern] });
  } catch {
    return false;
  }
}

async function main() {
  const s = await chrome.storage.local.get(DEFAULTS);
  writeFields(s);

  $("showKey").addEventListener("click", () => {
    const input = $("apiKey");
    input.type = input.type === "password" ? "text" : "password";
  });

  $("save").addEventListener("click", async () => {
    const s = readFields();
    let baseUrl = s.baseUrl.replace(/\/+$/, "");
    if (!/^https?:\/\//.test(baseUrl)) {
      setStatus("Base URL 必须以 http:// 或 https:// 开头", "err");
      return;
    }
    s.baseUrl = baseUrl;

    const granted = await requestApiOriginPermission(baseUrl);
    if (!granted) {
      setStatus("未授予该 API 域名的访问权限，请求可能被 CORS 拦截；仍已保存设置", "err");
    }
    await chrome.storage.local.set(s);
    setStatus(granted ? "已保存" : "已保存（但未授权 API 域名）", granted ? "ok" : "err");
  });

  $("test").addEventListener("click", async () => {
    const s = readFields();
    if (!s.apiKey) {
      setStatus("AI 模式需要 API Key，请先填写", "err");
      return;
    }
    setStatus("测试中…");
    try {
      const resp = await chrome.runtime.sendMessage({ type: "TEST", settings: s });
      setStatus(
        resp?.ok ? `连接成功，模型返回：${resp.output}` : `连接失败：${resp?.error || "未知错误"}`,
        resp?.ok ? "ok" : "err"
      );
    } catch (e) {
      setStatus(`无法连接后台：${e.message}`, "err");
    }
  });
}

main();
