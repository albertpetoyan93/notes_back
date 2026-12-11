import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../models/SecretLink", () => ({ default: { findByPk: vi.fn(), update: vi.fn(), destroy: vi.fn() } }));
vi.mock("../configs/DB/sequelize", () => ({ default: { query: vi.fn(), define: vi.fn() } }));
vi.mock("./NoteService", () => ({ default: {} }));
vi.mock("./NotificationService", () => ({ default: { create: vi.fn() } }));
vi.mock("./AuditService", () => ({ default: { record: vi.fn() } }));

import SecretLink from "../models/SecretLink";
import sequelize from "../configs/DB/sequelize";
import SecretLinkController from "../controller/SecretLinkController";

const open = async () => {
  const res = { set: vi.fn(), status: vi.fn(), send: vi.fn() };
  res.status.mockReturnValue(res);
  const next = vi.fn();
  await SecretLinkController.open({ params: { id: "abc" }, body: {} } as never, res as never, next);
  expect(next).not.toHaveBeenCalled();
  return { status: res.status.mock.calls[0][0], body: res.send.mock.calls[0][0] };
};

beforeEach(() => vi.resetAllMocks());

describe("secret link failures carry a code, so the app never reads the message", () => {
  it("gone", async () => {
    vi.mocked(SecretLink.findByPk).mockResolvedValue(null);
    vi.mocked(sequelize.query).mockResolvedValue([] as never);
    const { status, body } = await open();
    expect(status).toBe(404);
    expect(body).toEqual({
      code: "secret_gone",
      message: "This link no longer works. It was already opened, it expired, or the sender cancelled it.",
    });
  });

  it("wrong passphrase, with the tries left", async () => {
    vi.mocked(SecretLink.findByPk).mockResolvedValue({ proofHash: "a".repeat(64) } as never);
    vi.mocked(sequelize.query).mockResolvedValue([{ failedAttempts: 2 }] as never);
    const { status, body } = await open();
    expect(status).toBe(403);
    expect(body).toEqual({ code: "secret_wrong_passphrase", triesLeft: 3, message: "That passphrase isn't right. 3 tries left." });
  });

  it("destroyed after too many", async () => {
    vi.mocked(SecretLink.findByPk).mockResolvedValue({ proofHash: "a".repeat(64) } as never);
    vi.mocked(sequelize.query).mockResolvedValue([{ failedAttempts: 5 }] as never);
    const { status, body } = await open();
    expect(status).toBe(404);
    expect(body.code).toBe("secret_destroyed");
    expect(body.message).toMatch(/destroyed/);
  });
});
