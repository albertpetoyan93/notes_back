import { afterEach, describe, expect, it, vi } from "vitest";
import Company from "@src/models/Company";
import CompanyMember from "@src/models/CompanyMember";
import User from "@src/models/User";
import EmailService from "@src/services/EmailService";
import EmailVerificationService from "@src/services/EmailVerificationService";
import NotificationService from "@src/services/NotificationService";
import { recipient } from "@src/services/CompanyBilling";
import { notifyRecovery } from "@src/services/recoveryNotify";

/** Which language each customer email goes out in: the recipient's, English when they never chose one. */
afterEach(() => vi.restoreAllMocks());

describe("billing emails go to the person, or the company's owner, in their language", () => {
  it("a person's own language", async () => {
    vi.spyOn(User, "findByPk").mockResolvedValue({ email: "a@x.test", locale: "fr" } as never);
    expect(await recipient({ userId: 1 })).toEqual({ email: "a@x.test", companyName: null, locale: "fr" });
  });
  it("English when they never chose one", async () => {
    vi.spyOn(User, "findByPk").mockResolvedValue({ email: "a@x.test", locale: null } as never);
    expect((await recipient({ userId: 1 }))?.locale).toBe("en");
  });
  it("a company's mail is in its owner's language, not the company's name or anyone else's", async () => {
    vi.spyOn(Company, "findByPk").mockResolvedValue({ name: "Acme" } as never);
    vi.spyOn(CompanyMember, "findOne").mockResolvedValue({ userId: 9 } as never);
    const find = vi.spyOn(User, "findByPk").mockResolvedValue({ email: "boss@x.test", locale: "fr" } as never);
    expect(await recipient({ companyId: 3 })).toEqual({ email: "boss@x.test", companyName: "Acme", locale: "fr" });
    expect(find.mock.calls[0][0]).toBe(9);
  });
});

describe("the confirmation email", () => {
  it.each([["fr", "fr"], [null, "en"], ["de", "en"]])("for an account whose language is %s is sent in %s", async (saved, sentIn) => {
    const send = vi.spyOn(EmailService, "sendEmailConfirmation").mockResolvedValue(true as never);
    vi.spyOn(EmailService, "isConfigured").mockReturnValue(true);
    const user = { email: "new@x.test", locale: saved, update: vi.fn() };
    await EmailVerificationService.issue(user as never);
    expect((send.mock.calls[0][0] as { locale: string }).locale).toBe(sentIn);
  });
});

describe("vault recovery notices: each person in their own language", () => {
  it("tells the in-app notice and the email in each recipient's language", async () => {
    vi.spyOn(CompanyMember, "findAll").mockResolvedValue([{ userId: 1 }] as never);
    vi.spyOn(User, "findAll").mockResolvedValue([
      { id: 1, email: "owner@x.test", locale: "fr" },
      { id: 2, email: "custodian@x.test", locale: null },
    ] as never);
    vi.spyOn(NotificationService, "create").mockResolvedValue({} as never);
    const send = vi.spyOn(EmailService, "sendSecurityNotice").mockResolvedValue(true as never);
    await notifyRecovery(5, "Vault recovery was turned off in Acme. Recovery copies were deleted and open requests cancelled.", [2]);
    expect(send.mock.calls.map(([input]) => [input.to, (input as { locale?: string }).locale])).toEqual([
      ["owner@x.test", "fr"],
      ["custodian@x.test", "en"],
    ]);
  });
});
