// 本地转换功能测试：用真实词典跑贪心最长匹配
// 用法: node test/convert.js
"use strict";

const fs = require("fs");
const path = require("path");
const { buildMatcher, convertText } = require("../lib/converter.js");

const entries = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "data", "h2h-dict.json"), "utf8")
);
const matcher = buildMatcher(entries);

const cases = [
  ["한국을 사용합니다", "韓國을 使用합니다"],
  ["안녕하세요, 오늘은 날씨가 좋습니다", "安寧하세요, 오늘은 날씨가 좋습니다"],
  ["정부가 새로운 경제 정책을 발표했다", "政府가 새로운 經濟 政策을 發表했다"],
  ["학교에서 학생들과 함께 공부했습니다", "學校에서 學生들과 함께 工夫했습니다"],
  ["시간이 없어서 문제를 해결하지 못했다", "時間이 없어서 問題를 解決하지 못했다"],
  ["우리 가족은 서울에 삽니다", "우리 家族은 서울에 삽니다"],
  ["사진을 찍고 친구에게 편지를 보냈다", "寫眞을 찍고 親舊에게 便紙를 보냈다"],
  ["내일은 어제보다 더 추울 거예요", "來日은 昨日보다 더 추울 거예요"],
  ["https://example.com에서 정보를 확인하세요 123", "https://example.com에서 情報를 確認하세요 123"],
  ["비밀번호를 변경하고 계정을 보호하세요", "秘密番號를 變更하고 計定을 保護하세요"],
  ["이번에는 매우 중요한 문제입니다", "이번에는 매우 重要한 問題입니다"],
  ["국민을 위해 새로운 정책을 준비하고 있습니다", "國民을 爲해 새로운 政策을 準備하고 있습니다"],
  ["이미 확인했지만 아직 결과를 기다리고 있어요", "이미 確認했지만 아직 結果를 기다리고 있어요"],
];

let failed = 0;
for (const [input, expected] of cases) {
  const t0 = performance.now();
  const out = convertText(input, matcher);
  const ms = (performance.now() - t0).toFixed(1);
  const ok = out === expected;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} (${ms}ms) ${input}`);
  if (!ok) console.log(`  expected: ${expected}\n  actual:   ${out}`);
}

console.log(`${cases.length - failed}/${cases.length} 通过`);
if (failed) process.exit(1);
