import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../models/User", () => ({ default: { findByPk: vi.fn(), findOne: vi.fn(), create: vi.fn() } }));
vi.mock("../services/AuditService", () => ({ default: { record: vi.fn() } }));
vi.mock("../services/CompanyService", () => ({ default: { claimInvites: vi.fn() } }));
vi.mock("../services/FamilyService", () => ({ default: { claimInvites: vi.fn() } }));
vi.mock("../services/EmailVerificationService", () => ({ default: { issue: vi.fn() } }));
vi.mock("../services/EmailService", () => ({ default: {} }));
vi.mock("../util/userByEmail", () => ({ userByEmail: vi.fn() }));

import User from "../models/User";
import AuditService from "../services/AuditService";
import AuthService from "../services/AuthService";
import { asLocale } from "../util/locale";
import LockController from "./LockController";

const response = () => {
  const res = { status: vi.fn(), send: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
};

const patchSettings = async (body: Record<string, unknown>) => {
  const user = { update: vi.fn() };
  vi.mocked(User.findByPk).mockResolvedValue(user as never);
  const res = response();
  const next = vi.fn();
  await LockController.settings({ body, user: { id: 1 } } as never, res as never, next);
  return { user, res, next };
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("asLocale", () => {
  it("accepts exactly en and fr", () => {
    expect(asLocale("en")).toBe("en");
    expect(asLocale("fr")).toBe("fr");
    for (const value of ["FR", "de", "fr-FR", "", undefined, 5]) expect(asLocale(value)).toBeNull();
  });
});

describe("PATCH /api/auth/settings with a language", () => {
  it("saves it without an audit event", async () => {
    const { user, res, next } = await patchSettings({ locale: "fr" });
    expect(next).not.toHaveBeenCalled();
    expect(user.update).toHaveBeenCalledWith({ locale: "fr" });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(AuditService.record).not.toHaveBeenCalled();
  });

  it("refuses a language we don't have", async () => {
    const { user, res } = await patchSettings({ locale: "de" });
    expect(res.status).toHaveBeenCalledWith(400);
    expect(user.update).not.toHaveBeenCalled();
  });
});

describe("registration", () => {
  const register = async (locale: unknown) => {
    vi.mocked(User.create).mockResolvedValue({ id: 1, email: "a@b.fr" } as never);
    await AuthService.register({ username: "ana", email: "a@b.fr", password: "key", locale } as never);
    return vi.mocked(User.create).mock.calls[0][0] as { locale?: unknown };
  };

  it("keeps the language the sign-up screen was in", async () => {
    expect((await register("fr")).locale).toBe("fr");
  });

  it("never fails over a language it doesn't know", async () => {
    expect((await register("xx")).locale).toBeNull();
  });
});
