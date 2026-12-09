"use strict";
const $ = id => document.getElementById(id);

async function main() {
  const settings = await chrome.storage.local.get(H2HSettings.defaults);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let page;

  function render() {
    $("model").textContent = settings.model;
    $("mode").textContent = settings.displayMode === "annotate" ? "注释模式" : "替换模式";
    $("toggle").textContent = settings.enabled ? "停用自动转换" : "启用自动转换";
    $("convert").disabled = !page?.ok || !settings.enabled || !H2HSettings.canRequest(settings);
    $("reset").disabled = !page?.ok;
    let message;
    let kind = "";
    if (!page?.ok) message = "当前页面不可转换";
    else if (!settings.enabled) message = "自动转换已停用";
    else if (page.paused) message = "正在显示原文，点击「用 AI 转换本页」恢复转换";
    else if (!H2HSettings.canRequest(settings)) {
      message = "请先打开设置，填写模型和 API 连接信息";
      kind = "warn";
    } else if (page.error) {
      message = "部分段落未转换 · " + page.error;
      kind = "error";
    } else if (page.busy) message = "AI 转换中…";
    else message = page.changed ? "已替换 " + page.changed + " 处文本" : "已启用 · 当前显示原文";
    $("status").textContent = message;
    $("status").className = "status " + kind;
  }

  async function refresh() {
    if (tab?.id != null) {
      page = await chrome.tabs.sendMessage(tab.id, { type: "PING" }, { frameId: 0 }).catch(() => null);
    }
    render();
  }
  async function command(type) {
    if (tab?.id == null) return;
    await chrome.tabs.sendMessage(tab.id, { type }).catch(() => {});
    await refresh();
  }

  $("convert").addEventListener("click", () => command("CONVERT_NOW"));
  $("reset").addEventListener("click", () => command("RESET_PAGE"));
  $("toggle").addEventListener("click", async () => {
    settings.enabled = !settings.enabled;
    await chrome.storage.local.set({ enabled: settings.enabled });
    await refresh();
  });
  $("options").addEventListener("click", () => chrome.runtime.openOptionsPage());
  await refresh();
  setInterval(refresh, 800);
}

main();
