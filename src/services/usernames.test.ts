import { describe, expect, it } from "vitest";
import { usernameBase, usernameFromEmail } from "@src/services/usernames";

describe("usernameBase", () => {
  it("uses the part before @, in lower case", () => {
    expect(usernameBase("Mara.Smith@Example.com")).toBe("mara.smith");
  });
  it("drops characters a username can't have", () => {
    expect(usernameBase("o'neil+ads@x.com")).toBe("oneilads");
  });
  it("pads very short names and falls back to 'user'", () => {
    expect(usernameBase("ab@x.com")).toBe("abuser");
    expect(usernameBase("+++@x.com")).toBe("user");
  });
  it("keeps it to 30 characters", () => {
    expect(usernameBase(`${"a".repeat(50)}@x.com`)).toHaveLength(30);
  });
});

describe("usernameFromEmail", () => {
  it("returns the base when it is free", async () => {
    expect(await usernameFromEmail("mara@x.com", async () => false)).toBe("mara");
  });
  it("adds a 4-digit number when the base is taken", async () => {
    const taken = new Set(["mara"]);
    const name = await usernameFromEmail("mara@x.com", async (u) => taken.has(u), () => 0.5);
    expect(name).toBe("mara5500");
  });
  it("tries again when the numbered name is taken too", async () => {
    const taken = new Set(["mara", "mara1000"]);
    const values = [0, 0.1];
    const name = await usernameFromEmail("mara@x.com", async (u) => taken.has(u), () => values.shift() ?? 0.9);
    expect(name).toBe("mara1900");
  });
});
