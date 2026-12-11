import { describe, expect, it, vi } from "vitest";

vi.mock("../models/User", () => ({ default: { findByPk: vi.fn(), findOne: vi.fn(), create: vi.fn() } }));
vi.mock("../services/AuditService", () => ({ default: { record: vi.fn() } }));
vi.mock("../services/CompanyService", () => ({ default: { claimInvites: vi.fn() } }));
vi.mock("../services/FamilyService", () => ({ default: { claimInvites: vi.fn() } }));
vi.mock("../services/EmailVerificationService", () => ({ default: { issue: vi.fn() } }));
vi.mock("../services/EmailService", () => ({ default: {} }));
vi.mock("../util/userByEmail", () => ({ userByEmail: vi.fn(async () => null) }));

import AuthController from "./AuthController";
import AuthService from "../services/AuthService";

const reply = () => {
  const out: { status?: number; body?: unknown } = {};
  const res: any = {
    status(code: number) {
      out.status = code;
      return res;
    },
    send(body: unknown) {
      out.body = body;
      return res;
    },
  };
  return { res, out };
};
const request = (extra: object = {}) => ({ body: { email: "a@x.test", password: "nope" }, get: () => undefined, ip: "1.1.1.1", ...extra }) as any;

describe("a wrong password", () => {
  for (const [name, handler] of [["web", AuthController.login], ["extension", AuthController.extensionLogin]] as const) {
    it(`on the ${name} sign-in is just "Invalid credentials": the code is for the two-step challenge only`, async () => {
      vi.spyOn(AuthService, "login").mockRejectedValueOnce(new Error("Invalid credentials"));
      const { res, out } = reply();
      await handler(request(), res, vi.fn());
      expect(out.status).toBe(401);
      expect(out.body).toEqual({ message: "Invalid credentials" });
    });
  }
});
