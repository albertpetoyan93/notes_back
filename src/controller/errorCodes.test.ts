import { describe, expect, it, vi } from "vitest";

vi.mock("../models/User", () => ({ default: { findByPk: vi.fn(), findOne: vi.fn(), create: vi.fn() } }));
vi.mock("../services/AuditService", () => ({ default: { record: vi.fn() } }));
vi.mock("../services/CompanyService", () => ({ default: { claimInvites: vi.fn() } }));
vi.mock("../services/FamilyService", () => ({ default: { claimInvites: vi.fn() } }));
vi.mock("../services/EmailVerificationService", () => ({ default: { issue: vi.fn() } }));
vi.mock("../services/EmailService", () => ({ default: {} }));
vi.mock("../util/userByEmail", () => ({ userByEmail: vi.fn() }));

import AuthService from "../services/AuthService";
import CustomError from "../util/CustomError";
import { checkCollectionChange, owningCompany } from "../services/workItems";

const catchIt = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e as { message: string; status: number; code?: string };
  }
  throw new Error("did not throw");
};

describe("refusals clients react to carry a code beside the English text", () => {
  it("ownership refusals", () => {
    const two = catchIt(() => owningCompany([{ id: 1, companyId: 1 }, { id: 2, companyId: 2 }]));
    expect([two.code, two.status, two.message]).toEqual(["blocked_two_companies", 400, "An item can belong to only one company."]);
    const mixed = catchIt(() => owningCompany([{ id: 1, companyId: 1 }, { id: 2, companyId: null }]));
    expect([mixed.code, mixed.status]).toEqual(["blocked_mixed", 400]);
    const leave = catchIt(() => checkCollectionChange(5, [{ id: 9, companyId: null }]));
    expect([leave.code, leave.status, leave.message]).toEqual([
      "blocked_leave_company",
      409,
      "A company item stays in the company. Copy it to your personal vault instead.",
    ]);
    const other = catchIt(() => checkCollectionChange(5, [{ id: 9, companyId: 6 }]));
    expect(other.code).toBe("blocked_two_companies");
  });
  it("CustomError keeps an optional code", () => {
    expect(new CustomError("Unauthorized", 401, "unauthorized").code).toBe("unauthorized");
    expect("code" in new CustomError("x", 400)).toBe(false);
  });
});

describe("the sign-in challenge", () => {
  it("an expired one answers with challenge_expired", async () => {
    await expect(AuthService.readLoginChallenge("not-a-token", "web")).rejects.toMatchObject({
      message: "Sign-in expired. Enter your password again.",
      code: "challenge_expired",
    });
  });
});
