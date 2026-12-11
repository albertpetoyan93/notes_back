import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./userByEmail", () => ({ userByEmail: vi.fn() }));
vi.mock("../models/User", () => ({ default: { findByPk: vi.fn() } }));

import User from "../models/User";
import { frenchEnabled, localeForEmail, localeForUser, localeForUserId, localeFromHeader } from "./locale";
import { userByEmail } from "./userByEmail";

const on = { NODE_ENV: "development" };
const prodOff = { NODE_ENV: "production" };
const prodOn = { NODE_ENV: "production", FRENCH_ENABLED: "true" };

describe("frenchEnabled", () => {
  it("is on outside production and in production only with the variable", () => {
    expect(frenchEnabled(on)).toBe(true);
    expect(frenchEnabled({})).toBe(true);
    expect(frenchEnabled(prodOff)).toBe(false);
    expect(frenchEnabled({ NODE_ENV: "production", FRENCH_ENABLED: "false" })).toBe(false);
    expect(frenchEnabled(prodOn)).toBe(true);
  });
});

describe("localeFromHeader", () => {
  const h = (value: string | undefined, env = on) => localeFromHeader(value, env);
  it("picks the best supported language", () => {
    expect(h("fr")).toBe("fr");
    expect(h("fr-CA")).toBe("fr");
    expect(h("FR")).toBe("fr");
    expect(h("fr-CA,fr;q=0.9,en;q=0.8")).toBe("fr");
    expect(h("en,fr;q=0.5")).toBe("en");
    expect(h("de,fr;q=0.5")).toBe("fr");
    expect(h("fr;q=0.2, en;q=0.9")).toBe("en");
    expect(h("fr;q=0, en")).toBe("en");
  });
  it("is English for anything else, and never throws", () => {
    for (const value of ["de", "*", "", undefined, ";;;", "fr;q=abc", "x".repeat(10000), "fr;q=", ",,,"]) {
      expect(() => h(value as string)).not.toThrow();
    }
    expect(h("de")).toBe("en");
    expect(h("*")).toBe("en");
    expect(h("")).toBe("en");
    expect(h(undefined)).toBe("en");
    expect(h(";;;")).toBe("en");
  });
  it("is English while French is off", () => {
    expect(h("fr", prodOff)).toBe("en");
    expect(h("fr", prodOn)).toBe("fr");
  });
});

describe("localeForUser", () => {
  it("uses the saved language when valid", () => {
    expect(localeForUser({ locale: "fr" }, on)).toBe("fr");
    expect(localeForUser({ locale: "en" }, on)).toBe("en");
    for (const user of [{ locale: "de" }, { locale: null }, {}, null, undefined]) expect(localeForUser(user, on)).toBe("en");
    expect(localeForUser({ locale: "fr" }, prodOff)).toBe("en");
  });
});

describe("localeForEmail", () => {
  beforeEach(() => vi.mocked(userByEmail).mockReset());
  it("uses the account's language; with no account, the fallback; else English", async () => {
    vi.mocked(userByEmail).mockResolvedValueOnce({ locale: "fr" } as never);
    expect(await localeForEmail("a@x.com", "en", on)).toBe("fr");
    // An account that never chose a language keeps English: the fallback is for addresses with no account.
    vi.mocked(userByEmail).mockResolvedValueOnce({ locale: null } as never);
    expect(await localeForEmail("a@x.com", "fr", on)).toBe("en");
    vi.mocked(userByEmail).mockResolvedValueOnce(null as never);
    expect(await localeForEmail("new@x.com", "fr", on)).toBe("fr");
    vi.mocked(userByEmail).mockResolvedValueOnce(null as never);
    expect(await localeForEmail("new@x.com", undefined, on)).toBe("en");
  });
  it("is English when French is off, and when the lookup fails", async () => {
    vi.mocked(userByEmail).mockResolvedValue({ locale: "fr" } as never);
    expect(await localeForEmail("a@x.com", "fr", prodOff)).toBe("en");
    expect(userByEmail).not.toHaveBeenCalled();
    vi.mocked(userByEmail).mockRejectedValueOnce(new Error("db down"));
    expect(await localeForEmail("a@x.com", "fr", on)).toBe("en");
  });
});

describe("localeForUserId", () => {
  beforeEach(() => vi.mocked(User.findByPk).mockReset());
  it("uses the person's language, English when there is none or the lookup fails", async () => {
    vi.mocked(User.findByPk).mockResolvedValueOnce({ locale: "fr" } as never);
    expect(await localeForUserId(7, on)).toBe("fr");
    vi.mocked(User.findByPk).mockResolvedValueOnce(null as never);
    expect(await localeForUserId(7, on)).toBe("en");
    vi.mocked(User.findByPk).mockRejectedValueOnce(new Error("db down"));
    expect(await localeForUserId(7, on)).toBe("en");
  });
  it("is English when French is off, without looking anyone up", async () => {
    expect(await localeForUserId(7, prodOff)).toBe("en");
    expect(User.findByPk).not.toHaveBeenCalled();
  });
});
