import { describe, expect, it } from "vitest";
import { findMessages } from "./findMessages";

const texts = (source: string) => findMessages("x.ts", source).map((m) => m.text);

describe("findMessages", () => {
  it("finds errors thrown with English text", () => {
    expect(texts('throw new Error("Could not save");')).toEqual(["Could not save"]);
    expect(texts('throw new GroupError("Not a member", 403);')).toEqual(["Not a member"]);
    expect(texts('throw new CustomError("Unauthorized", 401);')).toEqual(["Unauthorized"]);
    expect(texts('throw Object.assign(new Error("Locked"), { status: 423 });')).toEqual(["Locked"]);
    expect(texts('fail(400, "An item can belong to only one company.", "x");')).toEqual(["An item can belong to only one company."]);
  });
  it("finds helpers that take the message first, and rate-limit bodies", () => {
    expect(texts('throw httpError("This item was changed elsewhere.", 409, { x: 1 });')).toEqual(["This item was changed elsewhere."]);
    expect(texts('throw fail("Your email is already confirmed.", 400);')).toEqual(["Your email is already confirmed."]);
    expect(texts('const limit = rateLimit({ windowMs: 1, message: { message: "Too many attempts. Try again in 15 minutes." } });')).toEqual([
      "Too many attempts. Try again in 15 minutes.",
    ]);
  });
  it("finds response bodies and named messages", () => {
    expect(texts('res.status(400).send({ message: "Bad email" });')).toEqual(["Bad email"]);
    expect(texts('res.json({ ok: false, message: cond ? "A one" : "A two" });')).toEqual(["A one", "A two"]);
    expect(texts('const CHALLENGE_EXPIRED = "Sign-in expired. Enter your password again.";')).toEqual(["Sign-in expired. Enter your password again."]);
  });
  it("turns values into placeholders", () => {
    expect(texts("throw new Error(`${name} is already a member of ${company}.`);")).toEqual(["{{1}} is already a member of {{2}}."]);
    expect(texts('throw new Error("Unknown plan " + plan);')).toEqual(["Unknown plan {{1}}"]);
  });
  it("leaves other text alone and honours i18n-ignore", () => {
    expect(texts('const a = { message: "Not a response" };')).toEqual([]);
    expect(texts('logger.err("Something broke");')).toEqual([]);
    expect(texts('throw new Error("x1"); // plain')).toEqual([]);
    expect(texts('// i18n-ignore: admin only\nthrow new Error("Admins only here");')).toEqual([]);
  });
});
