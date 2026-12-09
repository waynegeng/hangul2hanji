"use strict";
const FIELDS = ["apiKey", "baseUrl", "model", "displayMode", "maxConcurrent"];
const $ = id => document.getElementById(id);

function readFields() {
  const settings = Object.fromEntries(FIELDS.map(key => [key, $(key).value.trim()]));
  settings.maxConcurrent = Math.max(1, Math.min(5, Number.parseInt(settings.maxConcurrent, 10) || 2));
  settings.baseUrl = settings.baseUrl.replace(/\/+$/, "");
  return settings;
}

function setStatus(text, kind = "") {
  $("status").textContent = text;
  $("status").className = "status " + kind;
}

async function submit(testOnly) {
  const settings = readFields();
  try {
    if (!/^https?:\/\//i.test(settings.baseUrl)) throw new Error("API 地址须以 http:// 或 https:// 开头");
    const url = new URL(settings.baseUrl);
    if (!settings.model) throw new Error("请填写模型名");
    if (testOnly && !H2HSettings.canRequest(settings)) throw new Error("请填写 API Key");
    const origins = [url.protocol + "//" + url.hostname + "/*"];
    const granted = await chrome.permissions.request({ origins });
    if (testOnly) {
      if (!granted) throw new Error("请先授权访问该 API 域名");
      setStatus("测试中…");
      const response = await chrome.runtime.sendMessage({ type: "TEST", settings });
      if (!response?.ok) throw new Error(response?.error || "无法连接后台");
      setStatus("连接成功 · " + response.output, "ok");
    } else {
      await chrome.storage.local.set(settings);
      setStatus(granted ? "已保存" : "已保存，尚未授权访问 API 域名", granted ? "ok" : "err");
    }
  } catch (error) {
    setStatus(error.message, "err");
  }
}

async function main() {
  const settings = await chrome.storage.local.get(H2HSettings.defaults);
  for (const key of FIELDS) $(key).value = settings[key];
  $("showKey").addEventListener("click", () => {
    const input = $("apiKey");
    input.type = input.type === "password" ? "text" : "password";
    $("showKey").textContent = input.type === "password" ? "显示" : "隐藏";
  });
  $("save").addEventListener("click", () => submit(false));
  $("test").addEventListener("click", () => submit(true));
}

main();
