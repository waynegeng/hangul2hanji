"use strict";

const H2HEdits = {
  parse(text, response) {
    const fenced = response.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    let payload;
    try {
      payload = JSON.parse(fenced ? fenced[1] : response);
    } catch {
      throw new Error("模型未返回有效的 JSON");
    }
    if (!Array.isArray(payload?.edits)) throw new Error("模型返回的替换列表无效");

    const edits = [];
    for (const entry of payload.edits) {
      const { source, occurrence, hanja } = entry || {};
      if (typeof source !== "string" || !/^[가-힣]+$/u.test(source) ||
          typeof hanja !== "string" || !/^\p{Script=Han}+$/u.test(hanja) ||
          source.length !== Array.from(hanja).length ||
          !Number.isSafeInteger(occurrence) || occurrence < 1) {
        throw new Error("模型返回了无效的韩文或汉字");
      }
      let start = -1;
      for (let n = 0; n < occurrence; n++) {
        start = text.indexOf(source, start + 1);
        if (start === -1) throw new Error("模型给出的词语位置与原文不符");
      }
      edits.push({ start, end: start + source.length, hanja });
    }
    edits.sort((a, b) => a.start - b.start);
    for (let i = 1; i < edits.length; i++) {
      if (edits[i].start < edits[i - 1].end) throw new Error("模型给出的替换位置重叠");
    }
    return edits;
  },

  // Array positions follow DOM UTF-16 offsets. One Hanja goes back to the node
  // containing its source syllable, even when a word crosses a link or emphasis.
  render(text, parts, edits, mode) {
    const units = text.split("");
    for (const { start, end, hanja } of edits) {
      const characters = Array.from(hanja);
      for (let i = start; i < end; i++) units[i] = characters[i - start];
      if (mode === "annotate") units[end - 1] += "(" + text.slice(start, end) + ")";
    }
    return parts.map(({ start, original }) => units.slice(start, start + original.length).join(""));
  },
};

if (typeof module !== "undefined") module.exports = H2HEdits;
