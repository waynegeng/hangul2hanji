"use strict";

const H2HSettings = {
  defaults: {
    enabled: true,
    apiKey: "",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4.1-mini",
    displayMode: "replace",
    maxConcurrent: 2,
  },

  canRequest(settings) {
    if (!settings.baseUrl || !settings.model) return false;
    if (settings.apiKey) return true;
    try {
      return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(settings.baseUrl).hostname);
    } catch {
      return false;
    }
  },
};
