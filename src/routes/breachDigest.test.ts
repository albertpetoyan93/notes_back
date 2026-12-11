import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@src/middlwares/isAuth", () => ({
  default: (req: any, res: any, next: any) => {
    if (!req.get("x-test-user")) return res.status(401).end();
    req.user = { userId: Number(req.get("x-test-user")) };
    next();
  },
}));
vi.mock("@src/services/BreachDigestService", async (importOriginal) => {
  const actual: any = await importOriginal();
  return { ...actual, default: { isOn: vi.fn(async () => false), set: vi.fn(async () => undefined) } };
});
vi.mock("@src/configs/DB/sequelize", () => ({ default: { query: vi.fn() } }));
vi.mock("@src/models/User", () => ({ default: { findByPk: vi.fn() } }));

import User from "@src/models/User";
import BreachDigestService, { unsubscribeToken } from "@src/services/BreachDigestService";
import breachDigest from "./breachDigest";

const set = BreachDigestService.set as unknown as ReturnType<typeof vi.fn>;

function app() {
  const a = express();
  a.use(express.json());
  a.use("/api/breach-digest", breachDigest);
  return a;
}

describe("/api/breach-digest", () => {
  beforeEach(() => set.mockClear());

  it("reads and sets the switch for the signed-in user only", async () => {
    await request(app()).get("/api/breach-digest").expect(401);
    const res = await request(app()).get("/api/breach-digest").set("x-test-user", "5").expect(200);
    expect(res.body).toEqual({ enabled: false });
    await request(app()).put("/api/breach-digest").set("x-test-user", "5").send({ enabled: true }).expect(200);
    expect(set).toHaveBeenCalledWith(5, true);
    await request(app()).put("/api/breach-digest").set("x-test-user", "5").send({ enabled: "yes" }).expect(400);
  });

  it("turns it off from the email link with a valid token, without signing in", async () => {
    const res = await request(app()).get(`/api/breach-digest/unsubscribe?u=9&t=${unsubscribeToken(9)}`).expect(200);
    expect(res.text).toContain("won't get breach emails");
    expect(set).toHaveBeenCalledWith(9, false);
    await request(app()).post(`/api/breach-digest/unsubscribe?u=9&t=${unsubscribeToken(9)}`).expect(200);
  });

  it("refuses a wrong or borrowed token", async () => {
    await request(app()).get(`/api/breach-digest/unsubscribe?u=10&t=${unsubscribeToken(9)}`).expect(400);
    await request(app()).get("/api/breach-digest/unsubscribe?u=9&t=abc").expect(400);
    expect(set).not.toHaveBeenCalled();
  });
});

describe("the unsubscribe page speaks the reader's language", () => {
  const link = (id = 9) => `/api/breach-digest/unsubscribe?u=${id}&t=${unsubscribeToken(id)}`;
  const saved = (locale: string | null) => vi.mocked(User.findByPk).mockResolvedValue(locale === undefined ? null : ({ locale } as never));
  beforeEach(() => {
    set.mockClear();
    vi.mocked(User.findByPk).mockReset().mockResolvedValue(null as never);
  });

  it("follows the saved language of the person the link is for", async () => {
    saved("fr");
    const res = await request(app()).get(link()).set("Accept-Language", "en").expect(200);
    expect(res.text).toContain('<html lang="fr">');
    expect(res.text).toContain("vous ne recevrez plus d’e-mails d’alerte");
  });
  it("else follows the browser", async () => {
    saved(null);
    expect((await request(app()).get(link()).set("Accept-Language", "fr-CA,fr;q=0.9").expect(200)).text).toContain('<html lang="fr">');
    expect((await request(app()).get(link()).set("Accept-Language", "de").expect(200)).text).toContain('<html lang="en">');
    expect((await request(app()).get(link()).expect(200)).text).toContain("won't get breach emails");
  });
  it("a link that doesn't work is French for a French browser, and looks nobody up", async () => {
    const res = await request(app()).get("/api/breach-digest/unsubscribe?u=9&t=abc").set("Accept-Language", "fr").expect(400);
    expect(res.text).toContain("Ce lien ne fonctionne pas.");
    expect(User.findByPk).not.toHaveBeenCalled();
  });
  it("stays English while French is off", async () => {
    vi.stubEnv("NODE_ENV", "production");
    saved("fr");
    const res = await request(app()).get(link()).set("Accept-Language", "fr").expect(200);
    vi.unstubAllEnvs();
    expect(res.text).toContain('<html lang="en">');
    expect(res.text).toContain("won't get breach emails");
  });
  it("still turns the emails off when the language lookup fails", async () => {
    vi.mocked(User.findByPk).mockRejectedValue(new Error("db down"));
    await request(app()).get(link()).expect(200);
    expect(set).toHaveBeenCalledWith(9, false);
  });
});
