import { describe, expect, it } from "vitest";
import { EN_PAGES } from "./pageWords.en";
import { FR_PAGES } from "./pageWords.fr";
import { renderPage } from "./pageWords";

describe("the small server pages", () => {
  it("have French for every English page, written the French way", () => {
    expect(Object.keys(FR_PAGES).sort()).toEqual(Object.keys(EN_PAGES).sort());
    for (const key of Object.keys(EN_PAGES) as (keyof typeof EN_PAGES)[]) {
      expect(FR_PAGES[key], key).not.toBe(EN_PAGES[key]);
      expect(FR_PAGES[key], key).not.toMatch(/ [:;?!»]/);
      expect(FR_PAGES[key], key).not.toContain("'");
    }
  });
  it("render in the reader's language, with the language declared", () => {
    expect(renderPage("en", "newsDone")).toContain('<html lang="en">');
    expect(renderPage("en", "newsDone")).toContain(EN_PAGES.newsDone);
    expect(renderPage("fr", "newsDone")).toContain('<html lang="fr">');
    expect(renderPage("fr", "newsDone")).toContain(FR_PAGES.newsDone);
  });
});
