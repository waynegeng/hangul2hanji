(() => {
  "use strict";

  const BLOCKS = "body,address,article,aside,blockquote,caption,dd,details,dialog,div,dl,dt,fieldset," +
    "figcaption,figure,footer,form,h1,h2,h3,h4,h5,h6,header,hgroup,hr,li,main,nav,ol,p,section," +
    "summary,table,tbody,td,tfoot,th,thead,tr,ul";
  const SKIP = "script,style,noscript,textarea,input,select,option,code,pre,kbd,samp,var,canvas," +
    "svg,math,iframe,object,embed,video,audio,template,[contenteditable],[hidden],[aria-hidden='true']";
  const written = new Map();
  const ownWrites = new WeakMap();
  const dirty = new Set();
  const active = new Set();
  const failures = new Map();
  let versions = new WeakMap();
  let queue = [];
  let settings = H2HSettings.defaults;
  let paused = false;
  let timer;
  const observer = new MutationObserver(handleMutations);

  function enabled() {
    return settings.enabled && !paused && H2HSettings.canRequest(settings);
  }

  function originalOf(node) {
    const prior = written.get(node);
    if (prior && node.data === prior.displayed) return prior.original;
    written.delete(node);
    return node.data;
  }

  function write(node, value) {
    if (node.data === value) return;
    ownWrites.set(node, value);
    node.data = value;
  }

  function restoreNode(node) {
    const prior = written.get(node);
    if (!prior) return;
    if (node.data === prior.displayed) write(node, prior.original);
    written.delete(node);
  }

  function restoreSubtree(root) {
    for (const owner of failures.keys()) {
      if (root.contains(owner)) failures.delete(owner);
    }
    if (!written.size) return;
    if (root.nodeType === Node.TEXT_NODE) return restoreNode(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) restoreNode(walker.currentNode);
  }

  function resetPage() {
    clearTimeout(timer);
    timer = undefined;
    dirty.clear();
    queue = [];
    active.clear();
    versions = new WeakMap();
    for (const node of written.keys()) restoreNode(node);
    failures.clear();
  }

  function ownerOf(node) {
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    return element?.closest(BLOCKS) || document.body;
  }

  function invalidate(owner) {
    if (!owner || !owner.isConnected || dirty.has(owner)) return;
    versions.set(owner, (versions.get(owner) || 0) + 1);
    dirty.add(owner);
  }

  function discover(root) {
    if (root.nodeType !== Node.ELEMENT_NODE || root.closest(SKIP)) return;
    invalidate(ownerOf(root));
    for (const block of root.querySelectorAll(BLOCKS)) invalidate(block);
  }

  function handleMutations(records) {
    const internal = new Set();
    for (const change of records) {
      if (change.type === "characterData") {
        if (ownWrites.get(change.target) === change.target.data) {
          internal.add(change.target);
          continue;
        }
        ownWrites.delete(change.target);
        written.delete(change.target);
      }
      if (!enabled()) continue;
      if (change.type === "childList") {
        for (const node of change.removedNodes) restoreSubtree(node);
      }
      const element = change.target.nodeType === Node.TEXT_NODE ? change.target.parentElement : change.target;
      if (!element?.isConnected) continue;
      if (change.type === "attributes") {
        if (element.closest(SKIP)) restoreSubtree(element);
        else discover(element);
        invalidate(ownerOf(element.parentElement || element));
      }
      if (element.closest(SKIP)) continue;
      invalidate(ownerOf(element));
      if (change.type === "childList") {
        for (const node of change.addedNodes) discover(node);
      }
    }
    for (const node of internal) ownWrites.delete(node);
    if (dirty.size && timer === undefined) timer = setTimeout(flush, 90);
  }

  // A block owns its direct text and all inline descendants. Nested blocks are
  // collected independently, so a link inside a sentence keeps both its context and its DOM.
  function paragraphs(owner) {
    const result = [];
    let parts = [];
    let text = "";
    function finish() {
      if (parts.length && /[가-힣]/u.test(text)) result.push({ text, parts });
      parts = [];
      text = "";
    }
    function visit(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        const original = originalOf(node);
        if (original.length) {
          parts.push({ node, original, start: text.length });
          text += original;
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.matches(BLOCKS)) finish();
        else if (node.matches(SKIP)) text += " ";
        else if (node.tagName === "BR") text += "\n";
        else for (const child of node.childNodes) visit(child);
      }
    }
    for (const child of owner.childNodes) visit(child);
    finish();
    return result;
  }

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    if (!enabled()) return;
    queue = queue.filter(current);
    for (const owner of dirty) {
      failures.delete(owner);
      if (!owner.isConnected || owner.closest(SKIP)) continue;
      const rect = owner.getBoundingClientRect();
      const visible = rect.bottom > 0 && rect.top < innerHeight && rect.width > 0;
      for (const paragraph of paragraphs(owner)) {
        for (const { node } of paragraph.parts) {
          const prior = written.get(node);
          if (prior && prior.context !== paragraph.text) restoreNode(node);
        }
        queue.push({ ...paragraph, owner, visible, version: versions.get(owner), epoch: versions });
      }
    }
    dirty.clear();
    queue.sort((a, b) => Number(b.visible) - Number(a.visible));
    pump();
  }

  function current(job) {
    return job.epoch === versions && versions.get(job.owner) === job.version && job.owner.isConnected;
  }

  function pump() {
    const limit = Math.min(5, Math.max(1, Number(settings.maxConcurrent) || 2));
    while (enabled() && queue.length && active.size < limit) {
      const job = queue.shift();
      if (!current(job)) continue;
      active.add(job);
      void convert(job).finally(() => {
        active.delete(job);
        pump();
      });
    }
  }

  async function convert(job) {
    try {
      const response = await chrome.runtime.sendMessage({ type: "CONVERT", text: job.text });
      handleMutations(observer.takeRecords());
      if (!current(job) || job.owner.closest(SKIP) ||
          job.parts.some(p => !p.node.isConnected || originalOf(p.node) !== p.original)) return;
      if (!response?.ok) throw new Error(response?.error || "无法连接扩展后台");
      const outputs = H2HEdits.render(job.text, job.parts, response.edits, settings.displayMode);
      job.parts.forEach(({ node, original }, i) => {
        const displayed = outputs[i];
        if (displayed === original) written.delete(node);
        else written.set(node, { original, displayed, context: job.text });
        write(node, displayed);
      });
    } catch (error) {
      if (!current(job)) return;
      for (const { node } of job.parts) restoreNode(node);
      failures.set(job.owner, error.message);
    }
  }

  function scanPage() {
    if (enabled() && document.body) {
      discover(document.body);
      flush();
    }
  }

  function status() {
    return { ok: true, paused, busy: !!(dirty.size || queue.length || active.size),
      changed: written.size, error: failures.values().next().value || "" };
  }

  const ready = chrome.storage.local.get(H2HSettings.defaults).then(initial => {
    settings = initial;
    observer.observe(document.documentElement, {
      childList: true, subtree: true, characterData: true, attributes: true,
      attributeFilter: ["hidden", "aria-hidden", "contenteditable"],
    });
    scanPage();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    void ready.then(() => {
      const keys = Object.keys(changes).filter(key => Object.hasOwn(H2HSettings.defaults, key));
      if (!keys.length) return;
      for (const key of keys) settings[key] = changes[key].newValue ?? H2HSettings.defaults[key];
      if (keys.every(key => key === "maxConcurrent")) return pump();
      resetPage();
      if (keys.includes("enabled")) paused = false;
      scanPage();
    });
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!["PING", "RESET_PAGE", "CONVERT_NOW"].includes(message?.type)) return;
    ready.then(() => {
      if (message.type === "RESET_PAGE") {
        paused = true;
        resetPage();
      } else if (message.type === "CONVERT_NOW") {
        paused = false;
        scanPage();
      }
      sendResponse(status());
    }, error => sendResponse({ ok: false, error: error.message }));
    return true;
  });
})();
