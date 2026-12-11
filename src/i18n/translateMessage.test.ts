import { describe, expect, it } from "vitest";
import { translateMessage } from "./translateMessage";

const catalog = {
  "That code is not valid.": "Ce code n’est pas valide.",
  "{{1}} is already a member of {{2}}.": "{{1}} est déjà membre de {{2}}.",
  "{{1}} is already a member.": "{{1}} est déjà membre.",
  "Order {{1}} was swapped with {{2}}": "{{2}} remplace {{1}}",
};

describe("translateMessage", () => {
  const fr = (m: unknown) => translateMessage(m, "fr", catalog);
  it("translates an exact message and passes English through", () => {
    expect(fr("That code is not valid.")).toBe("Ce code n’est pas valide.");
    expect(translateMessage("That code is not valid.", "en", catalog)).toBe("That code is not valid.");
  });
  it("fills in a pattern, in the order the French wants", () => {
    expect(fr("Ana is already a member of Acme.")).toBe("Ana est déjà membre de Acme.");
    expect(fr("Order 1 was swapped with 2")).toBe("2 remplace 1");
  });
  it("picks the more specific pattern", () => {
    expect(fr("Ana is already a member.")).toBe("Ana est déjà membre.");
  });
  it("inserts text literally and never throws", () => {
    for (const name of ["$1", "$&", "{{x}}", "{{1}}", "(a|b)", "a.*b", "\\", "\n", "x".repeat(900)]) {
      expect(fr(`${name} is already a member of ${name}.`)).toBe(`${name} est déjà membre de ${name}.`);
    }
  });
  it("returns what it does not know, or is not text, unchanged", () => {
    expect(fr("Something nobody translated")).toBe("Something nobody translated");
    for (const value of [undefined, null, 5, { a: 1 }, ["x"]]) expect(fr(value)).toBe(value);
  });
});

describe("translateMessage with a catalog of values", () => {
  const sentences = { "Access for {{1}} to {{2}}.": "Accès de {{1}} à {{2}}." };
  const values = { "a member": "un membre", "vault #{{1}}": "coffre n° {{1}}" };
  const fr = (m: string) => translateMessage(m, "fr", sentences, values);
  it("translates a known word inside a value and leaves other values alone", () => {
    expect(fr("Access for a member to vault #12.")).toBe("Accès de un membre à coffre n° 12.");
    expect(fr("Access for ana@acme.com to Payroll.")).toBe("Accès de ana@acme.com à Payroll.");
  });
  it("does not touch values when no value catalog is given", () => {
    expect(translateMessage("Access for a member to vault #12.", "fr", sentences)).toBe("Accès de a member à vault #12.");
  });
  it("accepts a function for the values", () => {
    expect(translateMessage("Access for a member to Payroll.", "fr", sentences, (v) => v.toUpperCase())).toBe("Accès de A MEMBER à PAYROLL.");
  });
});

describe("a very long message (it can repeat what someone typed)", () => {
  it("passes through quickly instead of being matched against every pattern", () => {
    const typed = " Nothing was charged and nothing changed: you're still on ".repeat(20000);
    const message = `No confirmed account with email or username "${typed}"`;
    const started = Date.now();
    expect(translateMessage(message, "fr")).toBe(message);
    const long = `${"x".repeat(10000)} is already a member of Acme.`;
    expect(translateMessage(long, "fr", catalog)).toBe(long);
    expect(Date.now() - started).toBeLessThan(200);
  });
});

describe("billing errors with words filled in (default catalog)", () => {
  it("translates the plan, the billing period and the card fallback inside the French sentence", () => {
    expect(translateMessage("You already have Family.", "fr")).toBe("Vous avez déjà l’offre Famille.");
    expect(translateMessage("You already used your Team trial.", "fr")).toBe("Vous avez déjà utilisé votre essai Équipe.");
    expect(translateMessage("The card was declined. Nothing was charged and nothing changed: you're still on yearly.", "fr")).toBe(
      "La carte a été refusée. Rien n’a été débité et rien n’a changé : vous êtes toujours en facturation annuelle."
    );
    expect(translateMessage("Your card has insufficient funds. Nothing was charged. Update your card and try again.", "fr")).toBe(
      "Votre carte n’a pas assez de fonds. Rien n’a été débité. Mettez à jour votre carte et réessayez."
    );
  });
  it("leaves the same words alone in other messages", () => {
    expect(translateMessage('You already have a collection named "Team"', "fr")).toBe("Vous avez déjà une collection nommée « Team »");
  });
});
