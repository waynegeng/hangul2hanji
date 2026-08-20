# 汉谚混写转换器 · Hangul→Hanja Mixed Script Converter · 한글→한자 혼용 변환기

一个 Chrome 扩展，把现代韩文网页实时转换为**汉谚混写（국한문혼용）**风格：汉字词转成汉字（한국 → 韓國、사용 → 使用），助词、语尾、固有词、外来词保留谚文。

A Chrome extension that converts modern Korean web pages into **mixed Hanja–Hangul script (국한문혼용)** in real time: Sino-Korean words become Hanja (한국 → 韓國, 사용 → 使用), while particles, endings, native words and loanwords stay in Hangul.

현대 한글 웹페이지를 **국한문혼용**으로 실시간 변환하는 Chrome 확장 프로그램입니다. 한자어는 한자로(한국 → 韓國, 사용 → 使用), 조사·어미·고유어·외래어는 한글로 유지합니다.

---

**README 语言 / Languages / 언어:** [中文](#中文说明) · [English](#english) · [한국어](#한국어)

---

# 中文说明

## 简介

一款面向韩语学习者和复古书写爱好者的 Chrome 扩展（Manifest V3）：打开任意韩文网页，正文会自动变成汉谚混写风格。无需任何配置即可使用。

## 为什么快

早期版本整页都交给 LLM 逐段转换，一段一次 API 往返，慢且消耗额度。现在改为**本地词典优先**：

1. 内置 22 万词条谚文→汉字词典（由 rime-korean 汉字数据 + 韩国国立国语院 NIKL/TOPIK 官方词表构建）；
2. content script 抓取页面文本，background 用贪心最长匹配本地转换（单段 <1ms，免费，不出设备）；
3. LLM 降级为可选的「AI 精修」：需要语境级准确时在弹窗点一下即可（BYOK，自带 Key）。

## 安装

1. 打开 `chrome://extensions`
2. 右上角开启「开发者模式」
3. 点「加载已解压的扩展程序」，选择本项目文件夹
4. 打开任意韩文网页，几百毫秒内自动完成转换

> 访问 `file://` 本地文件时，需要在扩展详情页开启「允许访问文件网址」。

## 设置

| 配置 | 说明 | 默认 |
|---|---|---|
| 转换引擎 | 本地词典（快）或纯 AI（慢但更准） | 本地词典 |
| API Key | 仅 AI 模式需要，只存本地 | 空 |
| Base URL | OpenAI 兼容接口地址 | `https://api.openai.com/v1` |
| 模型 | 模型名 | `chat-latest` |
| 显示模式 | 替换（한국→韓國）或注释（韓國(한국)） | 替换 |
| 分块大小 / 并发数 | 仅 AI 精修时使用 | 1200 / 2 |

AI 模式兼容任意 OpenAI 兼容服务（DeepSeek、Moonshot、Ollama 本地等）。自定义域名首次保存会弹出权限请求，用于绕过 CORS。

## 词典与质量

- 构建脚本：[tools/build-dict.js](tools/build-dict.js)；
- 两道质量门：常见固有词（사람/우리/나무…）零误转、常用汉字词零遗漏（[test/quality.js](test/quality.js)）；
- 内置规则屏蔽高频语法词碰撞（하고/위해/가서/라고…）与固有动词活用形的罕见汉字撞车（기다리고 → 幾多離苦 这类）；
- 词典路线无法处理的：同音词需要语境（경기 = 競技/景氣）、单音节汉字词组成的词（초기화）——用「AI 精修本页」补。

## 测试

```bash
node test/quality.js   # 词典质量门
node test/convert.js   # 本地转换功能测试（13 个真实句例）
node test/smoke.js     # LLM 管道冒烟测试
```

## 已知限制

- 本地模式不做语境消歧，个别同音词可能选错汉字；
- AI 精修后动态新增的内容默认不再精修，需要时再点一次；
- iframe 也会转换，popup 操作只作用于最先响应的 frame；
- 词典约 6MB，首次加载约 200ms，常驻内存约 60MB。

## 路线图

- 同音词上下文消歧（统计式）；
- 舶来语 → 英文（국한영혼용 三语混写）；
- 图标、国际化、Chrome Web Store 打包。

## 数据来源与许可

- 谚文→汉字数据：rime-korean（[sgqy/rime-korean](https://github.com/sgqy/rime-korean)）`data/30khanja.txt`，基于 Choe Hwanjin 的 libhangul 汉字数据；
- 高频词与权威汉字：NIKL/TOPIK 词表（[julienshim/combined_korean_vocabulary_list](https://github.com/julienshim/combined_korean_vocabulary_list)），数据来自韩国国立国语院；
- 生成产物 `data/h2h-dict.json` 为以上数据的派生整理，分发时请保留来源署名。

---

# English

## Overview

A Chrome extension (Manifest V3) for Korean learners and fans of traditional Korean orthography: open any Korean web page and the body text is converted to mixed Hanja–Hangul script automatically, with zero configuration required.

## Why It's Fast

Early versions sent the whole page to an LLM block by block — one API round-trip per block, slow and token-hungry. The rewrite is **dictionary-first**:

1. Ships a 220K-entry Hangul→Hanja dictionary (built from rime-korean hanja data + the National Institute of Korean Language NIKL/TOPIK vocabulary lists);
2. The content script extracts page text and the background worker converts it locally with greedy longest-match (<1ms per segment, free, nothing leaves your device);
3. The LLM is demoted to an optional **AI Refine** button — click it in the popup when you want context-aware accuracy (BYOK, bring your own key).

## Install

1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** and select this folder
4. Open any Korean page — conversion finishes within a few hundred milliseconds

> For local `file://` pages, enable "Allow access to file URLs" on the extension detail page.

## Settings

| Setting | Description | Default |
|---|---|---|
| Engine | Local dictionary (fast) or pure AI (accurate) | Local dictionary |
| API Key | Needed only for AI mode; stored locally | empty |
| Base URL | Any OpenAI-compatible endpoint | `https://api.openai.com/v1` |
| Model | Model name | `chat-latest` |
| Display mode | Replace (한국→韓國) or annotate (韓國(한국)) | Replace |
| Chunk size / Concurrency | Used by AI refine only | 1200 / 2 |

AI mode works with any OpenAI-compatible service (DeepSeek, Moonshot, local Ollama, …). Custom domains request a permission on first save to bypass CORS.

## Dictionary & Quality

- Build script: [tools/build-dict.js](tools/build-dict.js);
- Two quality gates: zero false conversions of common native words (사람/우리/나무…) and zero coverage misses on common Sino-Korean words ([test/quality.js](test/quality.js));
- Built-in rules suppress high-frequency grammar collisions (하고/위해/가서/라고…) and rare-Hanja collisions with native verb inflections (기다리고 → 幾多離苦);
- What a dictionary can't do: context-dependent homonyms (경기 = 競技/景氣) and words built from single-syllable morphemes (초기화) — use **AI Refine** for those.

## Tests

```bash
node test/quality.js   # dictionary quality gate
node test/convert.js   # local conversion tests (13 real sentences)
node test/smoke.js     # LLM pipeline smoke test
```

## Known Limitations

- Local mode does no contextual disambiguation, so some homonyms may pick the wrong Hanja;
- After AI refine, newly loaded dynamic content is not auto-refined (click the button again);
- iframes are converted too; popup actions affect the first responding frame only;
- The dictionary is ~6 MB: ~200 ms first load, ~60 MB resident memory.

## Roadmap

- Statistical context disambiguation for homonyms;
- Loanword → English (국한영혼용 three-script mixed writing);
- Icons, i18n, Chrome Web Store packaging.

## Data Sources & License

- Hangul→Hanja data: [sgqy/rime-korean](https://github.com/sgqy/rime-korean) `data/30khanja.txt`, based on Choe Hwanjin's libhangul hanja data;
- High-frequency words & authoritative Hanja: NIKL/TOPIK vocabulary list ([julienshim/combined_korean_vocabulary_list](https://github.com/julienshim/combined_korean_vocabulary_list)), data from the National Institute of the Korean Language;
- The generated `data/h2h-dict.json` is a derived compilation of the above; keep attribution when redistributing.

---

# 한국어

## 개요

한국어 학습자와 국한문혼용(漢韓文混用) 애호가를 위한 Chrome 확장 프로그램(Manifest V3)입니다. 한글 웹페이지를 열면 본문이 자동으로 국한문혼용으로 변환되며, 별도 설정 없이 바로 사용할 수 있습니다.

## 왜 빠른가

초기 버전은 페이지 전체를 LLM에 블록 단위로 보내 한 구간당 API 왕복이 필요해 느리고 토큰도 많이 썼습니다. 새 버전은 **로컬 사전 우선** 방식입니다:

1. 22만 개 한글→한자 어휘 사전 내장(rime-korean 한자 데이터 + 국립국어원 NIKL/TOPIK 어휘표 기반);
2. content script가 페이지 텍스트를 추출하고 background가 탐욕 최장일치 방식으로 로컬 변환(구간당 <1ms, 무료, 기기 밖으로 나가지 않음);
3. LLM은 선택형 **AI 정교화** 버튼으로 격하 — 맥락까지 고려한 정확도가 필요할 때 팝업에서 클릭(BYOK, 본인 키 사용).

## 설치

1. `chrome://extensions` 열기
2. 오른쪽 위 **개발자 모드** 켜기
3. **압축 해제된 확장 프로그램을 로드**하고 이 폴더 선택
4. 아무 한글 웹페이지나 열면 수백 밀리초 안에 변환 완료

> `file://` 로컬 파일은 확장 프로그램 상세 페이지에서 "파일 URL에 대한 액세스 허용"을 켜야 합니다.

## 설정

| 항목 | 설명 | 기본값 |
|---|---|---|
| 변환 엔진 | 로컬 사전(빠름) 또는 순수 AI(정확) | 로컬 사전 |
| API Key | AI 모드에서만 필요, 로컬에만 저장 | 없음 |
| Base URL | OpenAI 호환 엔드포인트 | `https://api.openai.com/v1` |
| 모델 | 모델 이름 | `chat-latest` |
| 표시 모드 | 치환(한국→韓國) 또는 주석(韓國(한국)) | 치환 |
| 청크 크기 / 동시 요청 | AI 정교화 전용 | 1200 / 2 |

AI 모드는 OpenAI 호환 서비스(DeepSeek, Moonshot, 로컬 Ollama 등) 모두 사용 가능합니다. 사용자 정의 도메인은 CORS 우회를 위해 첫 저장 시 권한 요청이 표시됩니다.

## 사전과 품질

- 빌드 스크립트: [tools/build-dict.js](tools/build-dict.js);
- 두 가지 품질 게이트: 흔한 고유어(사람/우리/나무…) 오변환 0건, 흔한 한자어 누락 0건([test/quality.js](test/quality.js));
- 고빈도 문법어 충돌(하고/위해/가서/라고…)과 고유어 동사 활용형의 희귀 한자 충돌(기다리고 → 幾多離苦)을 규칙으로 차단;
- 사전으로 해결할 수 없는 것: 문맥이 필요한 동음이의어(경기 = 競技/景氣), 단음절 한자어로만 된 단어(초기화) — **AI 정교화**로 보완.

## 테스트

```bash
node test/quality.js   # 사전 품질 게이트
node test/convert.js   # 로컬 변환 기능 테스트(실제 문장 13개)
node test/smoke.js     # LLM 파이프라인 스모크 테스트
```

## 알려진 한계

- 로컬 모드는 문맥 판별을 하지 않아 일부 동음이의어의 한자가 틀릴 수 있습니다;
- AI 정교화 이후 동적으로 추가된 콘텐츠는 자동 정교화되지 않습니다(버튼 다시 클릭);
- iframe도 변환되며, 팝업 동작은 먼저 응답한 frame에만 적용됩니다;
- 사전이 약 6MB: 첫 로드 약 200ms, 상주 메모리 약 60MB.

## 로드맵

- 동음이의어 문맥 판별(통계 기반);
- 외래어 → 영어(국한영혼용 3중 혼용);
- 아이콘, i18n, Chrome Web Store 배포.

## 데이터 출처와 라이선스

- 한글→한자 데이터: [sgqy/rime-korean](https://github.com/sgqy/rime-korean) `data/30khanja.txt`(Choe Hwanjin의 libhangul 한자 데이터 기반);
- 고빈도 어휘·표준 한자: NIKL/TOPIK 어휘표([julienshim/combined_korean_vocabulary_list](https://github.com/julienshim/combined_korean_vocabulary_list), 국립국어원 데이터);
- 생성물 `data/h2h-dict.json`은 위 데이터의 파생 정리본이므로 재배포 시 출처를 밝혀 주세요.
