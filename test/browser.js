"use strict";

// Loads the actual MV3 extension against a loopback Chat Completions fixture.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");

const extension = path.resolve(__dirname, "..");
const story = "그 의사는 사퇴할 의사가 없다.";
const initial = '<!doctype html><meta charset="utf-8"><p id="story">그 <a href="#doctor">의사</a>는 사퇴할 ' +
  '<strong>의사</strong>가 없다.</p><p id="native">어제 친구가 보고 싶다.</p>' +
  '<p id="split"><b>한</b><a href="#nation">국</a>이다.</p>';
const calls = [];
let release;
let releaseOld;
let invalid = true;

async function serve(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.writeHead(204).end();
  if (req.url === "/page") return res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(initial);
  if (req.url !== "/v1/chat/completions") return res.writeHead(404).end();
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const { messages } = JSON.parse(raw);
  const text = messages[1].content;
  calls.push(text);
  const edits = [];
  if (text === story) {
    edits.push({ source: "의사", occurrence: 1, hanja: "醫師" }, { source: "의사", occurrence: 2, hanja: "意思" });
  } else if (text.includes("연패")) {
    edits.push({ source: "연패", occurrence: 1, hanja: text.includes("우승") ? "連霸" : "連敗" });
  } else if (text.includes("한국")) {
    edits.push({ source: text.startsWith("오류") && invalid ? "없는말" : "한국", occurrence: 1, hanja: "韓國" });
  }
  if (text === "지연된 한국" && !release) await new Promise(resolve => { release = resolve; });
  if (text === "이전 한국" && !releaseOld) await new Promise(resolve => { releaseOld = resolve; });
  res.writeHead(200, { "Content-Type": "application/json" })
    .end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ edits }) } }] }));
}

async function until(check, label) {
  for (let i = 0; i < 150; i++) {
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error("Timed out: " + label);
}

async function main() {
  const server = http.createServer((req, res) => serve(req, res).catch(() => res.writeHead(500).end()));
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "hangul2hanji-test-"));
  let browser;
  async function launch() {
    browser = await chromium.launchPersistentContext(profile, {
      channel: "chromium", executablePath: process.env.CHROMIUM_PATH || undefined, headless: true,
      ignoreDefaultArgs: ["--disable-extensions"],
      args: ["--disable-extensions-except=" + extension, "--load-extension=" + extension],
    });
    return browser.serviceWorkers()[0] || browser.waitForEvent("serviceworker", { timeout: 15000 });
  }

  try {
    const worker = await launch();
    await worker.evaluate(baseUrl => chrome.storage.local.set({
      baseUrl, apiKey: "", model: "fixture", enabled: true, displayMode: "replace",
    }), base + "/v1");
    let page = await browser.newPage();
    await page.goto(base + "/page");
    const shows = (selector, text) => until(async () => (await page.locator(selector).textContent()) === text, text);
    await shows("#story", "그 醫師는 사퇴할 意思가 없다.");
    await shows("#split", "韓國이다.");
    assert.equal(await page.locator("#story a").textContent(), "醫師");
    assert.equal(await page.locator("#split a").getAttribute("href"), "#nation");
    assert.equal(await page.locator("#native").textContent(), "어제 친구가 보고 싶다.");
    assert.ok(calls.includes(story) && calls.includes("어제 친구가 보고 싶다."));
    assert.ok(!calls.includes("의사") && !calls.includes("국"));

    await page.bringToFront();
    const [popup] = await Promise.all([
      browser.waitForEvent("page"),
      worker.evaluate(() => chrome.tabs.create({ active: false, url: chrome.runtime.getURL("popup/popup.html") })),
    ]);
    await popup.locator("#reset:enabled").waitFor();
    await page.evaluate(() => {
      const paragraph = document.createElement("p");
      paragraph.id = "news";
      paragraph.innerHTML = '선수가 우승해 <b>3연패</b>를 달성했다.';
      document.body.append(paragraph);
    });
    await shows("#news b", "3連霸");
    await page.evaluate(() => { document.querySelector("#news").firstChild.data = "선수가 또 패해 "; });
    await shows("#news b", "3連敗");
    assert.ok(calls.includes("선수가 또 패해 3연패를 달성했다."));

    await worker.evaluate(() => chrome.storage.local.set({ displayMode: "annotate" }));
    await shows("#split", "韓國(한국)이다.");
    assert.equal(await page.locator("#split b").textContent(), "韓");
    assert.equal(await page.locator("#split a").textContent(), "國(한국)");
    assert.equal(calls.filter(t => t === "한국이다.").length, 1);
    console.log("PASS initial paragraphs, inline markup, abstention, dynamic edits and cached annotations");

    async function append(id, text) {
      await page.evaluate(([id, text]) => {
        const p = document.createElement("p");
        p.id = id;
        p.textContent = text;
        document.body.append(p);
      }, [id, text]);
    }
    const long = "긴 문단 ".repeat(250) + "한국";
    await append("long", long);
    await shows("#long", long.replace("한국", "韓國(한국)"));
    assert.ok(calls.includes(long));

    await append("stale", "이전 한국");
    await until(() => Boolean(releaseOld), "previous paragraph in flight");
    await page.evaluate(() => { document.querySelector("#stale").firstChild.data = "새로운 한국"; });
    await shows("#stale", "새로운 韓國(한국)");
    releaseOld();
    await page.waitForTimeout(150);
    assert.equal(await page.locator("#stale").textContent(), "새로운 韓國(한국)");
    console.log("PASS complete long paragraph and stale response after a site edit");

    await append("bad", "오류 한국");
    await until(async () => (await popup.locator("#status").textContent()).includes("未转换"), "invalid response");
    assert.equal(await page.locator("#bad").textContent(), "오류 한국");
    invalid = false;
    await popup.locator("#convert").click();
    await shows("#bad", "오류 韓國(한국)");

    await append("slow", "지연된 한국");
    await until(() => Boolean(release), "request in flight");
    await page.evaluate(() => { document.querySelector("#story strong").firstChild.data = "사이트 수정"; });
    await popup.locator("#reset").click();
    await shows("#story", "그 의사는 사퇴할 사이트 수정가 없다.");
    await shows("#split", "한국이다.");
    await append("paused", "대기 한국");
    release();
    await page.waitForTimeout(300);
    assert.ok(!calls.includes("대기 한국"));
    assert.equal(await page.locator("#slow").textContent(), "지연된 한국");
    await popup.locator("#convert").click();
    await shows("#paused", "대기 韓國(한국)");
    console.log("PASS manual retry, restore during an in-flight request, and resume");

    const count = calls.filter(t => t === story).length;
    await browser.close();
    browser = undefined;
    await launch();
    page = await browser.newPage();
    await page.goto(base + "/page");
    await shows("#story", "그 醫師(의사)는 사퇴할 意思(의사)가 없다.");
    assert.equal(calls.filter(t => t === story).length, count);
    console.log("PASS persistent cache after a browser restart");
  } finally {
    release?.();
    releaseOld?.();
    await browser?.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    if (path.dirname(profile) === path.resolve(os.tmpdir()) && path.basename(profile).startsWith("hangul2hanji-test-")) {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
