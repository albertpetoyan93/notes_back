import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EnvVars from "@src/common/EnvVars";
import EmailService from "@src/services/EmailService";
import { emailCases } from "./emailCases";

/**
 * The English truth: every customer email, exactly as sent today. Changing English wording means
 * changing a snapshot on purpose. French work must leave these untouched.
 */
const mail = EnvVars.Mail as { From: string; SecurityFrom?: string };
let sendMail: ReturnType<typeof vi.fn>;

beforeEach(() => {
  sendMail = vi.fn().mockResolvedValue({});
  vi.spyOn(EmailService, "isConfigured").mockReturnValue(true);
  vi.spyOn(EmailService as any, "transport").mockReturnValue({ sendMail });
  mail.From = "2keevo <support@2keevo.com>";
  mail.SecurityFrom = "2keevo Security <security@2keevo.com>";
  (EnvVars as any).FrontendOrigin = "https://app.2keevo.com";
});
afterEach(() => vi.restoreAllMocks());

const cases = emailCases();

describe("English emails stay exactly as they are", () => {
  for (const [name, send] of Object.entries(cases)) {
    it(name, async () => {
      await send();
      expect(sendMail).toHaveBeenCalledTimes(1);
      expect(sendMail.mock.calls[0][0]).toMatchSnapshot();
    });
  }
});
