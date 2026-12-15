import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./userByEmail", () => ({ userByEmail: vi.fn() }));
vi.mock("../models/User", () => ({ default: { findByPk: vi.fn() } }));

import User from "../models/User";
import { localeForEmail, localeForUser, localeForUserId, localeFromHeader } from "./locale";
import { userByEmail } from "./userByEmail";

describe("localeFromHeader", () => {
  const h = (value: string | undefined) => localeFromHeader(value);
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
});

describe("localeForUser", () => {
  it("uses the saved language when valid", () => {
    expect(localeForUser({ locale: "fr" })).toBe("fr");
    expect(localeForUser({ locale: "en" })).toBe("en");
    for (const user of [{ locale: "de" }, { locale: null }, {}, null, undefined]) expect(localeForUser(user)).toBe("en");
  });
});

describe("localeForEmail", () => {
  beforeEach(() => vi.mocked(userByEmail).mockReset());
  it("uses the account's language; with no account, the fallback; else English", async () => {
    vi.mocked(userByEmail).mockResolvedValueOnce({ locale: "fr" } as never);
    expect(await localeForEmail("a@x.com", "en")).toBe("fr");
    // An account that never chose a language keeps English: the fallback is for addresses with no account.
    vi.mocked(userByEmail).mockResolvedValueOnce({ locale: null } as never);
    expect(await localeForEmail("a@x.com", "fr")).toBe("en");
    vi.mocked(userByEmail).mockResolvedValueOnce(null as never);
    expect(await localeForEmail("new@x.com", "fr")).toBe("fr");
    vi.mocked(userByEmail).mockResolvedValueOnce(null as never);
    expect(await localeForEmail("new@x.com", undefined)).toBe("en");
  });
  it("is English when the lookup fails", async () => {
    vi.mocked(userByEmail).mockRejectedValueOnce(new Error("db down"));
    expect(await localeForEmail("a@x.com", "fr")).toBe("en");
  });
});

describe("localeForUserId", () => {
  beforeEach(() => vi.mocked(User.findByPk).mockReset());
  it("uses the person's language, English when there is none or the lookup fails", async () => {
    vi.mocked(User.findByPk).mockResolvedValueOnce({ locale: "fr" } as never);
    expect(await localeForUserId(7)).toBe("fr");
    vi.mocked(User.findByPk).mockResolvedValueOnce(null as never);
    expect(await localeForUserId(7)).toBe("en");
    vi.mocked(User.findByPk).mockRejectedValueOnce(new Error("db down"));
    expect(await localeForUserId(7)).toBe("en");
  });
});
