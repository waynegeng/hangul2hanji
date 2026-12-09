"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { parse, render } = require("../lib/edits.js");

test("two senses in the same paragraph and one word across a link", () => {
  const text = "🙂의사는 사퇴할 의사가 없다.";
  const parts = [{ start: 0, original: "🙂의" }, { start: 3, original: "사" },
    { start: 4, original: "는 사퇴할 의사가 없다." }];
  const edits = parse(text, JSON.stringify({ edits: [
    { source: "의사", occurrence: 2, hanja: "意思" },
    { source: "의사", occurrence: 1, hanja: "醫師" },
  ] }));
  assert.deepEqual(render(text, parts, edits, "replace"), ["🙂醫", "師", "는 사퇴할 意思가 없다."]);
  assert.deepEqual(render(text, parts, edits, "annotate"), ["🙂醫", "師(의사)", "는 사퇴할 意思(의사)가 없다."]);
});

test("abstentions leave the exact source text intact", () => {
  const text = "어제 친구가 보고 싶었다. https://example.test/42";
  const edits = parse(text, '{"edits":[]}');
  assert.deepEqual(render(text, [{ start: 0, original: text }], edits, "annotate"), [text]);
});

test("invalid, ungrounded and conflicting edits cannot rewrite a paragraph", () => {
  const text = "한국어";
  const good = { source: "한국", occurrence: 1, hanja: "韓國" };
  for (const entry of [
    { ...good, occurrence: 2 }, { ...good, occurrence: 0 }, { ...good, source: "중국" },
    { ...good, hanja: "韓" }, { ...good, hanja: "<b>" }, { ...good, hanja: "韓국" },
  ]) assert.throws(() => parse(text, JSON.stringify({ edits: [entry] })));
  assert.throws(() => parse(text, JSON.stringify({ edits: [good, { source: "국어", occurrence: 1, hanja: "國語" }] })));
  assert.throws(() => parse(text, '{"text":"韓國語"}'));
  assert.throws(() => parse(text, "韓國語"));
});
