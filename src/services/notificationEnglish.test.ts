import { afterEach, describe, expect, it, vi } from "vitest";
import AuditEvent from "@src/models/AuditEvent";
import User from "@src/models/User";
import sequelize from "@src/configs/DB/sequelize";
import AuditService from "@src/services/AuditService";
import CollectionService from "@src/services/CollectionService";
import EmailService from "@src/services/EmailService";
import NotificationService from "@src/services/NotificationService";
import SecretLinkService from "@src/services/SecretLinkService";
import SignInAlertService from "@src/services/SignInAlertService";
import { encrypt } from "@src/util/encryption";

/** The English of notices built from pieces, pinned so French work can't change it. */
afterEach(() => vi.restoreAllMocks());

const lastNotice = (spy: { mock: { calls: unknown[][] } }) => String(spy.mock.calls.at(-1)![1]);

describe("the notice when a one-time link is opened", () => {
  const opened = async (row: Record<string, unknown>) => {
    vi.spyOn(SecretLinkService as any, "checkPassphrase").mockResolvedValue(undefined);
    vi.spyOn(sequelize, "query").mockResolvedValue([{ ciphertext: "c", iv: "i", salt: null, createdBy: 4, noteId: null, ...row }] as never);
    vi.spyOn(sequelize.models.SecretLink ?? ({} as any), "update").mockResolvedValue([1] as never);
    const create = vi.spyOn(NotificationService, "create").mockResolvedValue({} as never);
    await SecretLinkService.open("abc");
    return lastNotice(create);
  };
  it("without a label, one view", async () => {
    expect(await opened({ label: null, viewCount: 1, maxViews: 1 })).toBe("Your one-time link was opened.");
  });
  it("with a label, one view", async () => {
    expect(await opened({ label: encrypt("Wi-Fi"), viewCount: 1, maxViews: 1 })).toBe('Your one-time link "Wi-Fi" was opened.');
  });
  it("without a label, several views", async () => {
    expect(await opened({ label: null, viewCount: 2, maxViews: 5 })).toBe("Your one-time link was opened (2 of 5 views used).");
  });
  it("with a label, several views", async () => {
    expect(await opened({ label: encrypt("Wi-Fi"), viewCount: 2, maxViews: 5 })).toBe('Your one-time link "Wi-Fi" was opened (2 of 5 views used).');
  });
});

describe("the notice about a new sign-in", () => {
  const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0 Safari/537.36";
  const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36";
  const signIn = async (event: Record<string, unknown>) => {
    vi.spyOn(AuditEvent, "findAll").mockResolvedValue([{ userAgent: MAC, createdAt: new Date() }] as never);
    vi.spyOn(User, "findByPk").mockResolvedValue({ id: 1, email: "a@x.test", locale: null } as never);
    vi.spyOn(EmailService, "sendNewSignIn").mockResolvedValue(true as never);
    const create = vi.spyOn(NotificationService, "create").mockResolvedValue({} as never);
    await SignInAlertService.afterLogin({ id: 9, actorId: 1, createdAt: new Date(), ...event } as never);
    return lastNotice(create);
  };
  it("with the address", async () => {
    expect(await signIn({ userAgent: WIN, ip: "1.2.3.4" })).toBe(
      "New sign-in from Chrome on Windows (IP 1.2.3.4). Not you? Change your password and sign out other devices in Security settings."
    );
  });
  it("without one", async () => {
    expect(await signIn({ userAgent: WIN, ip: null })).toBe(
      "New sign-in from Chrome on Windows. Not you? Change your password and sign out other devices in Security settings."
    );
  });
  it("from a device it can't name", async () => {
    expect(await signIn({ userAgent: "curl/8", ip: null })).toBe(
      "New sign-in from an unknown device. Not you? Change your password and sign out other devices in Security settings."
    );
  });
});

describe("the notice when an admin gives themselves a vault", () => {
  const told = async (permission: "view" | "edit", via?: string) => {
    vi.spyOn(AuditService, "record").mockResolvedValue(undefined as never);
    vi.spyOn(User, "findByPk").mockResolvedValue({ email: "boss@x.test" } as never);
    vi.spyOn(CollectionService as any, "otherManagers").mockResolvedValue([8]);
    const create = vi.spyOn(NotificationService, "create").mockResolvedValue({} as never);
    await CollectionService.recordSelfAccess(1, 2, 3, permission, via);
    return lastNotice(create);
  };
  it("by asking for it", async () => {
    expect(await told("edit")).toBe("boss@x.test gave themselves edit access to a vault you manage. Your 2keevo hands them its key.");
  });
  it("through a group or everyone", async () => {
    expect(await told("view", "the group Ops")).toBe(
      "boss@x.test gave themselves view access to a vault you manage (through the group Ops). Your 2keevo hands them its key."
    );
    expect(await told("view", "all members")).toBe(
      "boss@x.test gave themselves view access to a vault you manage (through all members). Your 2keevo hands them its key."
    );
  });
});
