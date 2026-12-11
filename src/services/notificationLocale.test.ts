import { afterEach, describe, expect, it, vi } from "vitest";
import Notification from "@src/models/Notification";
import User from "@src/models/User";
import NotificationService from "@src/services/NotificationService";

const NB = " ";
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const made = async (userLocale: string | null | "missing" | "error", message: string, noteId?: number) => {
  const create = vi.spyOn(Notification, "create").mockResolvedValue({} as never);
  const find = vi.spyOn(User, "findByPk");
  if (userLocale === "error") find.mockRejectedValue(new Error("db down"));
  else find.mockResolvedValue((userLocale === "missing" ? null : { locale: userLocale }) as never);
  await NotificationService.create(5, message, noteId);
  return create.mock.calls[0][0] as { userId: number; message: string; noteId: number | null };
};

describe("a notice is written in the language of the person who gets it", () => {
  const english = `Ana left the collection "Ops"`;
  const french = `Ana a quitté la collection «${NB}Ops${NB}»`;

  it("French for someone who chose French", async () => {
    expect(await made("fr", english, 12)).toEqual({ userId: 5, message: french, noteId: 12 });
  });
  it("English for English, for no choice, for a missing account and when the lookup fails", async () => {
    for (const who of ["en", null, "missing", "error"] as const) expect((await made(who, english)).message).toBe(english);
  });
  it("English while French is off (production without the switch)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect((await made("fr", english)).message).toBe(english);
  });
  it("English for a sentence nobody translated, and the item stays unset", async () => {
    expect(await made("fr", "A brand new sentence")).toEqual({ userId: 5, message: "A brand new sentence", noteId: null });
  });
});
