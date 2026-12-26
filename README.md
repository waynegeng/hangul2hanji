# 汉谚混写转换器 · Hangul→Hanja Mixed Script Converter · 한글→한자 혼용 변환기

[中文](#中文说明) · [English](#english) · [한국어](#한국어)

## 中文说明

这款 Chrome 扩展让 AI 根据完整韩文段落，将含义和汉字写法都明确的汉字词转为汉谚混写。表示医生的 `의사` 可写成「醫師」，表示意愿时可写成「意思」。固有词、外来词、助词、语尾和无法确定的词保留韩文。

### 安装与设置

1. 在 `chrome://extensions` 开启开发者模式，点击「加载已解压的扩展程序」，选择含有 `manifest.json` 的目录。
2. 在扩展设置中填写兼容 OpenAI Chat Completions 的 API 地址、模型和 Key，保存并授权访问对应域名。本机免鉴权服务可将 Key 留空。升级后可沿用已有连接设置。
3. 打开或刷新韩文网页。要转换本地 HTML 文件，在扩展详情中开启「允许访问文件网址」。

默认地址为 `https://api.openai.com/v1`，首次安装默认模型为 `gpt-4.1-mini`。其他服务请填写实际提供的模型名。可选择替换（韓國）或注释（韓國(한국)），并设置每个页面框架的并发数（1–5，默认 2）。

### 网页转换

- 页面加载后优先处理可见段落。手动点击「用 AI 转换本页」或网页动态增加、修改文字时，同样按完整段落转换，段内链接和强调格式保留。
- 段落直接发往设置的服务。模型只返回原词位置和对应汉字。回复与原文不符或请求失败时，该段显示韩文，可手动重试。模型仍可能选错同音词，注释模式方便对照。
- 浏览器在本机保存最近写入的 400 条有效段落结果。同一接口、模型和原文可复用缓存，切换显示模式也可复用。API Key 保存在浏览器本地。
- 「还原本页原文」会恢复本页并暂停自动转换。点击「用 AI 转换本页」或刷新可恢复。全局停用也会还原已转换的文本。

## English

This Chrome extension converts Korean webpages to mixed Hanja–Hangul script. The AI reads a whole paragraph, including text across inline links and emphasis. It selects Hanja only where the sense and spelling are clear. Native words, loanwords, particles, endings and uncertain words stay in Hangul.

1. Enable developer mode at `chrome://extensions` and load the unpacked directory containing `manifest.json`.
2. Open the extension settings, enter an OpenAI-compatible Chat Completions URL, model and API key, then save. An unauthenticated loopback endpoint can use an empty key.
3. Open or reload a Korean page. Enable file URL access in the extension details to process local HTML.

The initial page, manual action and subsequent page updates use the same paragraph conversion. Visible paragraphs receive priority. Choose replacement or annotations such as 韓國(한국). The extension sends paragraphs to your configured endpoint and caches up to 400 successful results locally across visits. Failed requests or invalid edits leave the paragraph in its original script. Restoring the original pauses conversion for that page until you convert again or reload.

## 한국어

이 Chrome 확장 프로그램은 AI가 한글 문단 전체를 읽고 문맥상 뜻과 한자 표기가 분명한 한자어만 국한문혼용으로 바꿉니다. 고유어, 외래어, 조사, 어미와 판단하기 어려운 단어는 한글로 남깁니다. 링크나 강조 표시 안의 글자도 같은 문단의 문맥에 포함됩니다.

1. `chrome://extensions`에서 개발자 모드를 켜고 `manifest.json`이 들어 있는 폴더를 불러옵니다.
2. 확장 설정에 OpenAI Chat Completions 호환 주소와 모델명, API 키를 입력하고 저장합니다. 인증이 필요 없는 로컬 서버에 연결할 때는 키를 비워 둘 수 있습니다.
3. 한글 페이지를 열거나 새로고침합니다. 로컬 HTML 파일은 확장 세부정보에서 파일 URL 접근을 허용해야 합니다.

화면에 보이는 문단을 먼저 처리하며, 수동 변환과 동적으로 추가되거나 수정된 문단에도 같은 방식을 사용합니다. 한자만 표시하거나 韓國(한국)처럼 한글을 함께 표시할 수 있습니다. 문단은 설정한 서버로 전송되며, 변환 결과는 최대 400개까지 브라우저에 저장됩니다. 요청이 실패하거나 응답이 원문과 맞지 않으면 해당 문단의 원문을 표시합니다. 원문 복원을 누르면 그 페이지의 자동 변환이 멈추며, 수동 변환이나 새로고침으로 다시 시작할 수 있습니다.

## Tests

```sh
node --test test/convert.js test/smoke.js
```

The optional browser test loads the extension in Chromium and uses a loopback API fixture. It requires Node.js and Playwright with a Chromium build that supports unpacked extensions.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node test/browser.js
```

Set `CHROMIUM_PATH` to use another compatible Chromium executable. The extension itself requires no build step.

## 许可证 · License · 라이선스

自本次修订起，waynegeng 的原创部分采用 [MITNC-1.0](LICENSE)（MIT + NO CLAUDE）。排除对象及使用限制见第 2 条。历史版本沿用原许可，第三方内容按各自条款使用。

[MITNC-1.0](LICENSE) (MIT + NO CLAUDE) applies to original work by waynegeng from this revision onward. Section 2 defines the excluded parties and uses. Earlier versions retain their original terms. Third-party material remains under its own terms.

이번 개정부터 waynegeng의 독창적인 저작물에 [MITNC-1.0](LICENSE)이 적용됩니다. 이전 버전과 제3자 자료에는 기존 조건이 유지됩니다.
