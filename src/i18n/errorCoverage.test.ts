import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FR_ERRORS, FR_ERROR_VALUES } from "./errorCatalog.fr";
import { findMessages } from "./findMessages";
import { translateMessage } from "./translateMessage";

const src = path.resolve(__dirname, "..");
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
const rel = (file: string) => path.relative(src, file).split(path.sep).join("/");

// util/encryption.ts is left out on purpose: its errors are start-up checks for whoever runs the server.

/** Where customer-facing request errors come from. The admin app is English, so its folders are left out. */
const SCANNED = ["controller", "services", "middlwares", "routes", "util"];
const ADMIN = ["services/admin/", "admin/", "controller/Admin", "controller/admin"];
const files = SCANNED.flatMap((dir) => walk(path.join(src, dir)))
  .map(rel)
  .filter((file) => file !== "util/encryption.ts" && file.endsWith(".ts") && !/\.test\.ts$/.test(file) && !ADMIN.some((prefix) => file.startsWith(prefix)));

const missing = (file: string) =>
  findMessages(file, readFileSync(path.join(src, file), "utf8"))
    .filter((m) => translateMessage(m.text.replace(/\{\{\d+\}\}/g, "x"), "fr") === m.text.replace(/\{\{\d+\}\}/g, "x") && !(m.text in FR_ERRORS))
    .map((m) => `${file}:${m.line} ${JSON.stringify(m.text)}`);

describe("error catalog", () => {
  it("has French for every English message", () => {
    expect(files.flatMap(missing)).toEqual([]);
  });
  it("keeps placeholders and French typography", () => {
    const set = (t: string) => [...t.matchAll(/\{\{\d+\}\}/g)].map((m) => m[0]).sort();
    for (const [en, fr] of Object.entries(FR_ERRORS)) {
      expect(set(fr), en).toEqual(set(en));
      expect(fr, en).not.toMatch(/ [:;?!»]/);
      expect(fr, en).not.toMatch(/«(?! )/);
      expect(fr, en).not.toMatch(/\p{L}'\p{L}/u);
      expect((fr.match(/«/g) || []).length, en).toBe((fr.match(/»/g) || []).length);
      // eslint-disable-next-line no-control-regex
      expect(fr, en).not.toMatch(/[\u0000-\u001F]/);
      expect(fr, en).not.toBe(en);
    }
  });
  it("gives filled-in words only to messages it has", () => {
    expect(Object.keys(FR_ERROR_VALUES).filter((en) => !(en in FR_ERRORS))).toEqual([]);
  });
});
