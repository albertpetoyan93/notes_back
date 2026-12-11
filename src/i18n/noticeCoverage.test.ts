import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findNotices } from "./findMessages";
import { trNotice } from "./noticeWords";

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return walk(path);
    return /\.ts$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [path] : [];
  });

const files = ["controller", "services", "middlwares", "routes", "util"].flatMap((dir) => walk(join("src", dir)));

describe("findNotices", () => {
  it("finds what the app sends, follows a variable, and skips the unrelated create/notify", () => {
    const source = `
      const notice = "Your account was reset.";
      class A {
        async go() {
          await NotificationService.create(1, \`\${user.email} left the group "\${name}"\`);
          await NotificationService.create(2, notice);
          await this.notify(3, "Vault recovery done.");
          await Other.create(4, "Not a notice at all");
          await notifyRecovery(5, "Recovery was turned off.", []);
        }
      }`;
    expect(findNotices("a.ts", source).map((m) => m.text)).toEqual([
      '{{1}} left the group "{{2}}"',
      "Your account was reset.",
      "Vault recovery done.",
      "Recovery was turned off.",
    ]);
  });
});

describe("every notice the app sends has its French", () => {
  const sample = (text: string) => text.replace(/\{\{\d+\}\}/g, "Sam");
  it("scans the sources and finds notices", () => {
    expect(files.flatMap((f) => findNotices(f, readFileSync(f, "utf8"))).length).toBeGreaterThan(20);
  });
  for (const file of files) {
    const notices = findNotices(file, readFileSync(file, "utf8"));
    if (!notices.length) continue;
    it(file, () => {
      for (const { line, text } of notices) {
        expect(trNotice("fr", sample(text)), `${file}:${line} "${text}"`).not.toBe(sample(text));
      }
    });
  }
});
