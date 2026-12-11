import type { Locale } from "../util/locale";
import { EN_PAGES } from "./pageWords.en";
import { FR_PAGES } from "./pageWords.fr";

export type PageKey = keyof typeof EN_PAGES;

/** One small standalone page: the sentence in the reader's language, in 2keevo's frame. */
export const renderPage = (locale: Locale, key: PageKey) => {
  const text = locale === "fr" ? FR_PAGES[key] : EN_PAGES[key];
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>2keevo</title></head>
<body style="font-family:Segoe UI,system-ui,sans-serif;background:#eeecf6;color:#18192f;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px">
<main style="max-width:440px;background:#fff;border-radius:16px;padding:28px;box-shadow:0 10px 30px rgba(24,25,47,.1)">
<p style="margin:0 0 8px;font-weight:700;font-size:20px">2keevo</p><p style="margin:0;line-height:1.5">${text}</p></main></body></html>`;
};
