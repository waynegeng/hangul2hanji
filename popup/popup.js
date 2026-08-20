const $ = (id) => document.getElementById(id);

async function main() {
  const s = await chrome.storage.local.get({
    enabled: true,
    apiKey: "",
    model: "chat-latest",
    displayMode: "replace",
  });

  $("model").textContent = s.model;
  $("mode").textContent = s.displayMode === "annotate" ? "注释模式" : "替换模式";
  $("engine").textContent = s.engine === "llm" ? "纯 AI 引擎" : "本地词典引擎";
  $("toggle").textContent = s.enabled ? "停用" : "启用";
  $("toggle").classList.toggle("primary", !s.enabled);
  $("refine").disabled = !s.apiKey;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let ping = null;
  if (tab && tab.id != null) {
    try {
      ping = await chrome.tabs.sendMessage(tab.id, { type: "PING" });
    } catch {
      ping = null;
    }
  }

  const statusEl = $("status");
  const renderStatus = () => {
    if (!s.apiKey) {
      statusEl.textContent = "尚未设置 API Key，请先打开设置";
      statusEl.className = "status warn";
      return;
    }
    if (!ping || !ping.ok) {
      statusEl.textContent = "当前页面不可转换（如 chrome:// 页面）";
      statusEl.className = "status";
      return;
    }
    if (!s.enabled) {
      statusEl.textContent = "已停用";
      statusEl.className = "status";
      return;
    }
    if (ping.refined) {
      statusEl.textContent = "已启用 · AI 精修完成";
      statusEl.className = "status";
      return;
    }
    if (ping.error === "NO_KEY") {
      statusEl.textContent = "尚未设置 API Key，请先打开设置";
      statusEl.className = "status warn";
      return;
    }
    if (ping.error) {
      statusEl.textContent = `出错：${ping.error}`;
      statusEl.className = "status error";
      return;
    }
    statusEl.textContent = ping.busy
      ? `转换中…（已完成 ${ping.convertedCount} 段）`
      : `已启用 · 已转换 ${ping.convertedCount} 段`;
    statusEl.className = "status";
  };
  renderStatus();

  $("toggle").addEventListener("click", async () => {
    s.enabled = !s.enabled;
    await chrome.storage.local.set({ enabled: s.enabled });
    $("toggle").textContent = s.enabled ? "停用" : "启用";
    $("toggle").classList.toggle("primary", !s.enabled);
    renderStatus();
  });

  $("convert").addEventListener("click", async () => {
    if (!tab || tab.id == null) return;
    try {
      const resp = await chrome.tabs.sendMessage(tab.id, { type: "CONVERT_NOW" });
      if (resp?.ok) {
        ping = { ...ping, busy: false, convertedCount: resp.convertedCount, error: resp.error };
        renderStatus();
      }
    } catch {
      ping = null;
      renderStatus();
    }
  });

  $("refine").addEventListener("click", async () => {
    if (!tab || tab.id == null) return;
    if (!s.apiKey) return;
    $("refine").disabled = true;
    try {
      const resp = await chrome.tabs.sendMessage(tab.id, { type: "REFINE" });
      if (resp?.ok) {
        ping = {
          ...ping,
          busy: false,
          convertedCount: resp.convertedCount,
          refined: resp.refined,
          error: resp.error,
        };
        renderStatus();
      } else if (resp?.error === "BUSY") {
        statusEl.textContent = "正在转换中，请稍候再试";
        statusEl.className = "status warn";
      }
    } catch {
      ping = null;
      renderStatus();
    } finally {
      $("refine").disabled = !s.apiKey;
    }
  });

  $("reset").addEventListener("click", async () => {
    if (!tab || tab.id == null) return;
    try {
      await chrome.tabs.sendMessage(tab.id, { type: "RESET_PAGE" });
      ping = { ...ping, convertedCount: 0, error: "", refined: false };
      renderStatus();
    } catch {
      ping = null;
      renderStatus();
    }
  });

  $("options").addEventListener("click", () => chrome.runtime.openOptionsPage());
}

main();
