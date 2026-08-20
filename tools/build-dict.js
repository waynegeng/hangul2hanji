// 构建谚文→汉字词级词典（生成 data/h2h-dict.json）
// 数据源：
//   1) rime-korean 仓库 data/30khanja.txt（全量候选，带释义提示）
//   2) NIKL/TOPIK 官方高频词表 results.tsv（权威汉字与频率排名，覆盖优先）
// 用法：node tools/build-dict.js <rime-korean目录> [nikl.tsv] [输出路径]
"use strict";

const fs = require("fs");
const path = require("path");

const rimeDir = process.argv[2];
if (!rimeDir) {
  console.error("用法: node tools/build-dict.js <rime-korean目录> [nikl.tsv] [输出路径]");
  process.exit(1);
}
const niklPath = process.argv[3];
const outPath = process.argv[4] || path.join(__dirname, "..", "data", "h2h-dict.json");

const HANJA_SRC = path.join(rimeDir, "data", "30khanja.txt");

const RE_HANGUL_WORD = /^[가-힣]{2,}$/u; // 仅多音节纯谚文词
const RE_HANJA_OK = /^[\u4e00-\u9fff가-힣]+$/u; // 汉字或谚汉混合

// 手工校正：NIKL 词表留空但实际有汉字的标准写法
const OVERRIDES = new Map([
  ["어제", "昨日"],
  ["사진", "寫眞"],
  ["한국", "韓國"],
  ["휴대", "携帶"],
  ["내일", "來日"],
  ["지금", "只今"],
  ["주도", "主導"],
  ["주지", "周知"],
  ["기지", "基地"],
  ["적자", "赤字"],
  ["적도", "赤道"],
  ["위한", "爲한"],
  ["위해", "爲해"],
  ["위해서", "爲해서"],
  ["위하여", "爲하여"],
  ["인해", "因해"],
  ["자세한", "仔細한"],
  ["자세히", "仔細히"],
]);

// 手工屏蔽：NIKL 词表没覆盖到的常见固有词（代词/疑问词等）
const MANUAL_BLOCK = new Set(
  `우리 저희 너희 누구 무엇 무슨 어떤 아무 여기 저기 거기 어디 언제 어떻게
   이렇게 저렇게 그렇게 왜 뭐 누가 누구를 누구에게 무엇을
   사람 나라 하늘 땅 바다 숲 길 돌 흙 불 물 바람 구름 얼음 서리 안개
   생각 이름 이야기 마음 꿈 잠 소리 말
   밥 국수 떡 김치 반찬 찌개 고기 생선 채소 과일
   머리 얼굴 입술 어깨 손가락 발가락 무릎
   오늘 아침 저녁 새벽 봄 여름 가을 겨울
   가게 마을 동네 골목 마당 부엌
   되다 보다 주다 오다 가다 만들다
   좋다 나쁘다 크다 작다 많다 적다 빠르다 느리다
   아기 사위 아우 하루 조금 나무 강가 어귀 사거리 추위 염소 오리 거위 제비
   여우 노루 붕어 낙지 복어 고래 아귀 동태 은어 개미 자두 대추 수박 참외 오이
   호박 고추 보리 수수 상추 배추 이마 발목 허리 기침 하품 졸음 잔치 가위 도마
   손등 방귀 딱지 장가 시집 금방 방금 사과 도미 연어 제수
   손톱 발톱 무릎 정강이 종아리 허벅지 엉덩이 가슴 갈비
   멍 흉터 고름 침 땀 오줌 똥 트림 재채기 가지 열매
   하고 하지 하세 하면 하자 하라 해서 해도 해주 해보 어서 지만 지요 다가 고자
   하도 하란 하렴 하리 하리면 해보면 하지마
   조차 동안 대로 도록 보면 보자 주고 주면 주려 주자 주니
   세요 구나 군요 아도 어도 고요 다면 이면 이란 나마 이고 이자 이지
   위해 대한 관해 통해 하여 두고 아주 매우 정말 진짜 별로 전혀 결코 제법
   무척 요새 한창 이번 자주 주로 이미 미리 여태`.split(/\s+/)
);

// 引语语尾（다고/라군 等）撞车
for (const w of "다고 다자 다지 라군".split(" ")) MANUAL_BLOCK.add(w);

// 常见固有动词词干 × 活用结尾：自动屏蔽"无释义提示"的撞车条目
// （带提示的是标准词典词，如 보고=報告，保留）
const NATIVE_STEMS = `기다리 바라보 생각하 말하 살아 웃 울 놀 쉬 먹 마시 자 일어나 앉 서 걷
뛰 달리 읽 쓰 보 주 만들 하 되 있 없 가 오 찾 만나 보내 받 잡 놓 켜 끄 열 닫 씻 닦
빨 입 벗 신 두 넣 버리 움직이 멈추 고치 바꾸 도와 가르치 배우 떠나 들어가 나가 돌아가
돌아오 건너 지나 타 내리 오르 내 들 밀 당기 끌 던지 구르 넘어지 쓰러지 떨어지 깨지
부서지 망가지 고장나 아프 아쉽 반갑 기쁘 슬프 힘들 어렵 쉽 좋 나쁘 크 작 많 적 길 짧
넓 좁 높 낮 깊 얕 무겁 가볍 빠르 느리 늦 춥 덥 따뜻하 시원하 포근하 같아 좋아
싫 모르 알 가르 머물 머무르 살피 드리 주시 되시 계시 보이 들리 보여 어 와 돼 해 봐
줘`.split(/\s+/);

const NATIVE_ENDINGS = `다 고 면 니 라 자 는 던 겠 러 다가 아서 어서 지 지만 도 만 나 네 구나 군
았 었 을 게 걸 까 래 죠 고요 구요 다니 다면 더라 더군 든지 든가 니까 므로 면서 아야
어야 려고 려면 러니까 라니까 다니까 게 도록 듯 듯이 자마자 다시피 곤 데 나서 아도 어도
았어 었어 았고 었고 았던 었던 았을 었을 았으면 었으면 았나 었나 았네 었네 았구나
었구나 았군 었군 았지 었지 았죠 었죠 았다가 었다가 았더니 었더니 았더라 었더라 았더군
었더군 았을까 었을까 았을래 었을래 았을게 었을게 았을걸 었을걸 았을지 었을지 았을수록
었을수록 았겠 었겠 았으니 었으니 았으므로 었으므로 았다면 었다면 았다니 었다니 았든
었든 았든지 었든지 았네요 었네요 았나요 었나요 았군요 었군요 았죠요 었죠요 았다니까
었다니까 았으니까 었으니까 았다면서 었다면서 았다가 보면 서`.split(/\s+/);

function readLines(file) {
  return fs.readFileSync(file, "utf8").split(/\r?\n/);
}

function parseRime() {
  const byHangul = new Map();
  let raw = 0;
  let valid = 0;
  for (const line of readLines(HANJA_SRC)) {
    if (!line) continue;
    raw++;
    const parts = line.split(":");
    if (parts.length < 2) continue;
    const hangul = parts[0].normalize("NFKC");
    const hanja = parts[1].normalize("NFKC");
    const hint = parts.length >= 3 ? parts[2] : "";
    if (!RE_HANGUL_WORD.test(hangul)) continue;
    if (!RE_HANJA_OK.test(hanja)) continue;
    if (hangul === hanja) continue;
    if (!byHangul.has(hangul)) byHangul.set(hangul, []);
    byHangul.get(hangul).push({ hanja, hint });
    valid++;
  }
  return { byHangul, raw, valid };
}

function pickCandidates(byHangul) {
  // 对每个谚文词，优先选带释义提示的条目（通常即标准词义），否则取第一条
  const picked = new Map();
  const hintedSet = new Set();
  let hintedOnly = 0;
  for (const [hangul, cands] of byHangul) {
    const hinted = cands.find((c) => c.hint);
    const best = hinted || cands[0];
    picked.set(hangul, best.hanja);
    if (hinted) {
      hintedOnly++;
      hintedSet.add(hangul);
    }
  }
  return { picked, hintedOnly, hintedSet };
}

function parseNikl(tsvPath) {
  // 列：rank, word, part_of_speech, hanja, explanation, nikl_level, topik_level
  const best = new Map(); // hangul -> { rank, hanja }
  if (!tsvPath || !fs.existsSync(tsvPath)) return best;
  for (const line of readLines(tsvPath)) {
    if (!line || line.startsWith("rank\t")) continue;
    const cols = line.split("\t");
    if (cols.length < 4) continue;
    const rank = Number(cols[0]);
    const hangul = cols[1].replace(/\d+$/, ""); // 去掉同音词编号，如 가격03 → 가격
    const hanja = cols[3].normalize("NFKC");
    if (!hangul || !hanja) continue;
    if (!RE_HANGUL_WORD.test(hangul)) continue;
    if (!RE_HANJA_OK.test(hanja)) continue;
    const prev = best.get(hangul);
    if (!prev || (rank && rank < prev.rank)) best.set(hangul, { rank, hanja });
  }
  return best;
}

function emit(entries) {
  return JSON.stringify([...entries], null, 0);
}

const { byHangul, raw, valid } = parseRime();
const { picked, hintedOnly, hintedSet } = pickCandidates(byHangul);
const nikl = parseNikl(niklPath);

// 合并：NIKL/TOPIK 官方汉字优先，其余用 rime 首选
const merged = new Map(picked);
let overridden = 0;
for (const [hangul, { rank, hanja }] of nikl) {
  merged.set(hangul, hanja);
  if (picked.has(hangul) && picked.get(hangul) !== hanja) overridden++;
}

// 屏蔽手工固有词名单，再套用手工校正
let blocked = 0;
for (const w of MANUAL_BLOCK) {
  if (merged.delete(w)) blocked++;
}

// 自动屏蔽固有动词活用撞车（无标准释义提示者）
const autoBlocked = [];
for (const s of NATIVE_STEMS) {
  for (const e of NATIVE_ENDINGS) {
    const form = s + e;
    if (!hintedSet.has(form) && !nikl.has(form) && merged.delete(form)) {
      blocked++;
      autoBlocked.push(form);
    }
  }
}

// 固有动词活用形内部片段（如 기다리고 → 기다/리고）往往也是罕见撞车词，一并剔除
const fragSet = new Set();
for (const s of NATIVE_STEMS) {
  for (const e of NATIVE_ENDINGS) {
    const form = s + e;
    for (let len = 2; len <= form.length; len++) {
      for (let i = 0; i + len <= form.length; i++) {
        fragSet.add(form.slice(i, i + len));
      }
    }
  }
}
for (const key of [...merged.keys()]) {
  if (key.length >= 2 && fragSet.has(key) && !keepable(key)) {
    merged.delete(key);
    blocked++;
  }
}

function keepable(w) {
  return nikl.has(w) || hintedSet.has(w) || OVERRIDES.has(w);
}

for (const [w, hanja] of OVERRIDES) {
  merged.set(w, hanja);
}

console.log(`原始行数: ${raw}`);
console.log(`合法多音节条目: ${valid}`);
console.log(`去重后谚文词: ${byHangul.size}`);
console.log(`其中带提示(标准词义): ${hintedOnly}`);
console.log(`NIKL/TOPIK 命中词条: ${nikl.size}（覆盖 rime 首选 ${overridden} 条）`);
console.log(`屏蔽固有词: ${blocked}`);
console.log(`最终词条数: ${merged.size}`);

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, emit(merged), "utf8");
console.log(`已写出: ${outPath}`);
