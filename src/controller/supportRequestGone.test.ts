import { describe, expect, it, vi } from "vitest";

vi.mock("../services/admin/SupportRequestService", () => ({ default: { confirm: vi.fn() } }));

import SupportRequestService from "../services/admin/SupportRequestService";
import SupportRequestController from "./SupportRequestController";

describe("an expired or used support link", () => {
  it("answers 410 with the same message and a code the app can rely on", async () => {
    const message = "This link has expired or was already used. Contact support for a new one.";
    vi.mocked(SupportRequestService.confirm).mockRejectedValue(Object.assign(new Error(message), { status: 410 }));
    const res = { status: vi.fn(), send: vi.fn() };
    res.status.mockReturnValue(res);
    await SupportRequestController.confirm({ body: { token: "t" } } as never, res as never, vi.fn());
    expect(res.status).toHaveBeenCalledWith(410);
    expect(res.send).toHaveBeenCalledWith({ message, code: "link_gone" });
  });
});
