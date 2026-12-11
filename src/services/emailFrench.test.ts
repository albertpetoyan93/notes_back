import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EnvVars from "@src/common/EnvVars";
import EmailService from "@src/services/EmailService";
import { missingEmailWords } from "@src/i18n/emailWords";
import { FR_EMAIL } from "@src/i18n/emailWords.fr";
import { FR_NOTICES } from "@src/i18n/noticeWords.fr";
import { emailCases } from "./emailCases";

const mail = EnvVars.Mail as { From: string; SecurityFrom?: string };
let sendMail: ReturnType<typeof vi.fn>;
type Sent = { subject: string; text: string; html: string; from: string; headers?: Record<string, string> };
const sent = () => sendMail.mock.calls.at(-1)![0] as Sent;

beforeEach(() => {
  sendMail = vi.fn().mockResolvedValue({});
  vi.spyOn(EmailService, "isConfigured").mockReturnValue(true);
  vi.spyOn(EmailService as any, "transport").mockReturnValue({ sendMail });
  mail.From = "2keevo <support@2keevo.com>";
  mail.SecurityFrom = "2keevo Security <security@2keevo.com>";
  (EnvVars as any).FrontendOrigin = "https://app.2keevo.com";
  missingEmailWords.clear();
});
afterEach(() => vi.restoreAllMocks());

const placeholders = (text: string) => [...text.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1]).sort().join(",");

describe("every customer email in French", () => {
  const english = emailCases();
  const french = emailCases("fr");
  for (const name of Object.keys(french)) {
    it(`${name} is French all the way through`, async () => {
      await english[name]();
      const en = sent();
      await french[name]();
      const fr = sent();
      expect(missingEmailWords.size, [...missingEmailWords].join(" | ")).toBe(0);
      // Nothing left unfilled, and the French is not the English.
      for (const part of [fr.subject, fr.text, fr.html]) expect(part).not.toMatch(/\{\{|undefined|\[object/);
      if (name !== "discountRequested") {
        expect(fr.subject).not.toBe(en.subject);
        expect(fr.text).not.toBe(en.text);
      } else {
        // Staff read English: the admin app stays English.
        expect(fr).toEqual(en);
      }
      // Who it comes from, what it links to and its headers don't depend on the language.
      expect(fr.from).toBe(en.from);
      expect(fr.headers).toEqual(en.headers);
      expect(fr.text.match(/https?:\/\/\S+/g)).toEqual(en.text.match(/https?:\/\/\S+/g));
    });
  }
});

describe("French typography and facts", () => {
  it("dates and numbers follow French, the time stays UTC", async () => {
    await EmailService.sendTrialEnding({ to: "a@b.c", locale: "fr", planName: "Premium", endsAt: new Date("2026-12-09T14:30:00Z") });
    expect(sent().subject).toBe("Votre essai Premium se termine le 9 décembre");
    await EmailService.sendNewSignIn({ to: "a@b.c", locale: "fr", device: "Chrome on Mac", how: "with a passkey", ip: null, time: new Date("2026-12-09T14:30:00Z") });
    expect(sent().subject).toBe("Nouvelle connexion à 2keevo depuis Chrome sur Mac");
    expect(sent().text).toContain("Date : 9 déc. 2026");
    expect(sent().text).toContain("14:30 UTC");
    expect(sent().text).toContain("Méthode : avec une clé d’accès");
  });

  it("plan names use the glossary", async () => {
    await EmailService.sendComplimentaryGiven({ to: "a@b.c", locale: "fr", planName: "Team", endsAt: new Date("2026-12-09T14:30:00Z"), companyName: "Acme" });
    expect(sent().subject).toBe("Acme bénéficie de l’offre Équipe gratuitement jusqu’au 9 décembre 2026");
  });

  it("a title is quoted the French way, and a name can't break the HTML", async () => {
    await EmailService.sendNoteShare({ to: "a@b.c", locale: "fr", noteTitle: 'Wi-Fi <b>"x"</b>' });
    expect(sent().text).toContain("« Wi-Fi <b>\"x\"</b> »");
    expect(sent().html).toContain("Wi-Fi &lt;b&gt;&quot;x&quot;&lt;/b&gt;");
    expect(sent().html).not.toContain("<b>");
  });

  it("values are put in literally, even when they look like a placeholder", async () => {
    await EmailService.sendFamilyInvite({ to: "a@b.c", locale: "fr", organizer: "$& {{2}} $1" });
    expect(sent().subject).toBe("$& {{2}} $1 vous invite dans son offre Famille 2keevo");
  });

  it("no language, or English, gives the English email", async () => {
    await EmailService.sendFamilyInvite({ to: "a@b.c", organizer: "Olga" });
    const none = sent();
    await EmailService.sendFamilyInvite({ to: "a@b.c", locale: "en", organizer: "Olga" });
    expect(sent()).toEqual(none);
    expect(none.subject).toBe("Olga invited you to their 2keevo Family");
  });
});

describe("the French words", () => {
  it("keep the same placeholders as the English, and French typography", () => {
    for (const [english, french] of Object.entries({ ...FR_EMAIL, ...FR_NOTICES })) {
      expect(placeholders(french), english).toBe(placeholders(english));
      expect(french, english).not.toMatch(/ [:;?!»]/);
      expect(french, english).not.toMatch(/«(?! )/);
      expect(french, english).not.toContain("'");
    }
  });

  it("has no entry the emails no longer use", () => {
    const source = readFileSync("src/services/EmailService.ts", "utf8");
    // Words the callers hand in (plan and device names) live in their own list.
    for (const english of Object.keys(FR_EMAIL)) {
      const escaped = english.replace(/"/g, '\\"');
      expect(source.includes(escaped), english).toBe(true);
    }
  });

  it("translates each security notice the app sends", async () => {
    for (const english of Object.keys(FR_NOTICES).filter((k) => !k.includes("{{"))) {
      await EmailService.sendSecurityNotice({ to: "a@b.c", locale: "fr", what: english });
      expect(sent().text, english).toContain(FR_NOTICES[english]);
    }
    await EmailService.sendSecurityNotice({ to: "a@b.c", locale: "fr", what: "2keevo support made you the owner of Acme." });
    expect(sent().text).toContain("Le support 2keevo a fait de vous le propriétaire de Acme.");
    await EmailService.sendSecurityNotice({ to: "a@b.c", locale: "fr", what: "Some sentence nobody translated." });
    expect(sent().text).toContain("Some sentence nobody translated.");
  });
});
