"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");

test("background requests, cache isolation, abstentions and retries", async () => {
  const records = new Map();
  const calls = [];
  const settings = { baseUrl: "https://one.example/v1", apiKey: "fixture", model: "first" };
  let reply = '{"edits":[]}';
  let receive;
  const sandbox = vm.createContext({
    crypto: webcrypto, TextEncoder, URL, AbortController, setTimeout, clearTimeout,
    ParagraphCache: { read: async key => records.get(key), write: async (key, edits) => records.set(key, edits) },
    chrome: {
      storage: { local: { get: async defaults => ({ ...defaults, ...settings }) } },
      runtime: { onInstalled: { addListener() {} }, onMessage: { addListener: fn => { receive = fn; } } },
    },
    fetch: async (url, options) => {
      const body = JSON.parse(options.body);
      calls.push({ url, body });
      return { ok: true, json: async () => ({ choices: [{ message: { content: reply } }] }) };
    },
  });
  function load(file) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), sandbox, { filename: file });
  }
  sandbox.importScripts = (...files) => files.filter(file => file !== "lib/cache.js").forEach(load);
  load("background.js");
  const send = text => new Promise(resolve => receive({ type: "CONVERT", text }, {}, resolve));

  const text = "어제 친구가 보고 싶었다.";
  const [first, second] = await Promise.all([send(text), send(text)]);
  assert.ok(first.ok && second.ok);
  assert.equal(first.edits.length, 0);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.messages[1].content, text);
  settings.displayMode = "annotate";
  await send(text);
  assert.equal(calls.length, 1);
  settings.model = "second";
  await send(text);
  settings.baseUrl = "https://two.example/v1";
  await send(text);
  assert.equal(calls.length, 3);

  reply = "invalid";
  assert.equal((await send("한국")).ok, false);
  reply = '{"edits":[{"source":"한국","occurrence":1,"hanja":"韓國"}]}';
  const retry = await send("한국");
  assert.equal(retry.edits[0].hanja, "韓國");
  assert.equal(calls.length, 5);
});
