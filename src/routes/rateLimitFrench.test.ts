import express from "express";
import rateLimit from "express-rate-limit";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { translateErrors } from "../middlwares/translateErrors";

// The limiters in routes/auth.ts and routes/secrets.ts answer with { message }: it must arrive in French too.
describe("rate-limit answers", () => {
  it("are translated like any other error", async () => {
    const app = express();
    app.use("/api", translateErrors);
    app.use(
      "/api",
      rateLimit({ windowMs: 60_000, limit: 1, message: { message: "Too many attempts. Try again in 15 minutes." } }),
      (_req, res) => {
        res.json({ ok: true });
      },
    );
    await request(app).get("/api/x").set("Accept-Language", "fr");
    const blocked = await request(app).get("/api/x").set("Accept-Language", "fr");
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toBe("Trop de tentatives. Réessayez dans 15 minutes.");
  });
});
