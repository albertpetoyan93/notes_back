import { afterEach, describe, expect, it, vi } from "vitest";
import { translateErrors } from "./translateErrors";

import { FR_ERRORS } from "../i18n/errorCatalog.fr";

const run = (acceptLanguage: string | undefined, status: number, body: unknown) => {
  let sent: unknown;
  const res: any = { statusCode: status, json: (b: unknown) => ((sent = b), res) };
  const req: any = { get: (name: string) => (name === "accept-language" ? acceptLanguage : undefined) };
  translateErrors(req, res, () => undefined);
  res.json(body);
  return sent as any;
};

describe("translateErrors", () => {
  const known = Object.keys(FR_ERRORS).find((key) => !key.includes("{{"));
  it.skipIf(!known)("translates only the message of an error body, in French", () => {
    const out = run("fr", 400, { status: 400, message: known, code: "x", extra: [1] });
    expect(out.message).toBe(FR_ERRORS[known!]);
    expect([out.status, out.code, out.extra]).toEqual([400, "x", [1]]);
  });
  it.skipIf(!known)("leaves English, success bodies and non-string messages alone", () => {
    expect(run("en", 400, { message: known }).message).toBe(known);
    expect(run(undefined, 400, { message: known }).message).toBe(known);
    expect(run("fr", 200, { message: known }).message).toBe(known);
    expect(run("fr", 400, { message: 5 }).message).toBe(5);
    expect(run("fr", 400, ["a"])).toEqual(["a"]);
    expect(run("fr", 400, null)).toBeNull();
  });
  it("passes an unknown message through", () => {
    expect(run("fr", 500, { message: "Nobody translated this" }).message).toBe("Nobody translated this");
  });
});

describe("in production", () => {
  const known = Object.keys(FR_ERRORS).find((key) => !key.includes("{{"))!;
  afterEach(() => vi.unstubAllEnvs());
  it("translates for a French browser", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(run("fr", 400, { message: known }).message).toBe(FR_ERRORS[known]);
  });
});

describe("the admin app stays English", () => {
  const known = Object.keys(FR_ERRORS).find((key) => !key.includes("{{"))!;
  it("leaves errors under /api/admin alone whatever the browser asks for", () => {
    let sent: any;
    const res: any = { statusCode: 401, json: (b: unknown) => ((sent = b), res) };
    const req: any = { originalUrl: "/api/admin/auth/login", get: (name: string) => (name === "accept-language" ? "fr" : undefined) };
    translateErrors(req, res, () => undefined);
    res.json({ message: known });
    expect(sent.message).toBe(known);
  });
});

