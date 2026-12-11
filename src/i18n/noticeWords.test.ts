import { describe, expect, it } from "vitest";
import { trNotice } from "./noticeWords";

const NB = "\u00a0";
const fr = (text: string) => trNotice("fr", text);

describe("notices in French", () => {
  it("leaves English alone, and anything nobody translated", () => {
    expect(trNotice("en", "Ana left the collection \"Ops\"")).toBe("Ana left the collection \"Ops\"");
    expect(trNotice(undefined, "Ana left the collection \"Ops\"")).toBe("Ana left the collection \"Ops\"");
    expect(fr("Something nobody translated")).toBe("Something nobody translated");
  });

  it("puts names in as they are, and the standing-in words in French", () => {
    expect(fr(`Ana left the collection "Ops"`)).toBe(`Ana a quitté la collection «${NB}Ops${NB}»`);
    expect(fr("Someone shared an item with you")).toBe("Quelqu’un a partagé un élément avec vous");
    expect(fr("A member asked to join Ops.")).toBe("Un membre a demandé à rejoindre Ops.");
    expect(fr("You were added to Ops in your company.")).toBe("Vous avez été ajouté à Ops dans votre entreprise.");
  });

  it("writes a date the French way", () => {
    expect(fr("Ana asked for emergency access to your vault. They get it on December 9, 2026 unless you refuse.")).toBe(
      "Ana a demandé l’accès d’urgence à votre coffre. Cette personne l’obtient le 9 décembre 2026 sauf si vous refusez."
    );
    expect(fr("Ana asked for emergency access to your vault. They get it on March 1, 2027 unless you refuse.")).toContain("le 1er mars 2027");
  });

  it("names the device and the way in", () => {
    expect(fr("New sign-in from Chrome on Windows (IP 1.2.3.4). Not you? Change your password and sign out other devices in Security settings.")).toBe(
      `Nouvelle connexion depuis Chrome sur Windows (IP 1.2.3.4). Ce n’était pas vous${NB}? Changez votre mot de passe et déconnectez les autres appareils dans les paramètres de sécurité.`
    );
    expect(fr("New sign-in from an unknown device. Not you? Change your password and sign out other devices in Security settings.")).toContain("depuis un appareil inconnu.");
    // A group called "Party on Friday" is not a device.
    expect(fr("You were added to Party on Friday in Acme.")).toBe("Vous avez été ajouté à Party on Friday dans Acme.");
  });

  it("puts view and edit in French, and where the access came from", () => {
    expect(fr("boss@x.test gave themselves edit access to a vault you manage (through the group Ops). Your 2keevo hands them its key.")).toBe(
      "boss@x.test s’est donné un accès en modification à un coffre que vous gérez (via le groupe Ops). Votre 2keevo lui remet sa clé."
    );
    expect(fr("boss@x.test gave themselves view access to a vault you manage (through all members). Your 2keevo hands them its key.")).toContain(
      "accès en lecture"
    );
  });

  it("handles a name that looks like a placeholder or a pattern", () => {
    expect(fr(`$& {{2}} left the collection "$1"`)).toBe(`$& {{2}} a quitté la collection «${NB}$1${NB}»`);
  });
});
