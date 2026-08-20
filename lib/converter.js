// 谚文→汉谚混写 转换核心（纯函数，无 chrome API，可在 Node 测试）
"use strict";

function buildMatcher(entries) {
  const map = new Map();
  let maxLen = 2;
  for (const [hangul, hanja] of entries) {
    map.set(hangul, hanja);
    if (hangul.length > maxLen) maxLen = hangul.length;
  }
  return { map, maxLen };
}

// 贪心最长匹配：从每个位置尝试最长词典词，命中即替换，否则逐字跳过。
// 助词、语尾、固有词、外来词不在词典里，自然保持谚文。
function convertText(text, matcher) {
  const { map, maxLen } = matcher;
  if (!map.size) return text;
  let out = "";
  let i = 0;
  const n = text.length;
  while (i < n) {
    let hit = false;
    const limit = Math.min(maxLen, n - i);
    for (let len = limit; len >= 2; len--) {
      const hanja = map.get(text.slice(i, i + len));
      if (hanja) {
        out += hanja;
        i += len;
        hit = true;
        break;
      }
    }
    if (!hit) {
      out += text[i];
      i++;
    }
  }
  return out;
}

if (typeof module !== "undefined") {
  module.exports = { buildMatcher, convertText };
}
