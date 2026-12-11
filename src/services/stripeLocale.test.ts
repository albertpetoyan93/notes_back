import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import Subscription from "../models/Subscription";
import StripeService from "./StripeService";

const fake = {
  checkout: { sessions: { create: vi.fn() } },
  billingPortal: { sessions: { create: vi.fn() }, configurations: { list: vi.fn() } },
};
const service = StripeService as any;

afterAll(() => StripeService.setClient(null));

beforeEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
  StripeService.setClient(fake as unknown as Stripe);
  vi.spyOn(service, "ownerFor").mockResolvedValue({ userId: 5 });
  vi.spyOn(service, "stripeSubscription").mockResolvedValue(null);
  vi.spyOn(service, "customerFor").mockResolvedValue("cus_5");
  vi.spyOn(service, "priceId").mockResolvedValue("price_premium_month");
  vi.spyOn(service, "storedCustomer").mockResolvedValue("cus_5");
  vi.spyOn(Subscription, "findOne").mockResolvedValue(null as never);
  fake.checkout.sessions.create.mockResolvedValue({ url: "https://checkout.stripe.test/x" });
  fake.billingPortal.sessions.create.mockResolvedValue({ url: "https://portal.stripe.test/x" });
  fake.billingPortal.configurations.list.mockResolvedValue({ data: [] });
});

const checkout = async (locale?: "en" | "fr") => {
  await StripeService.checkout(5, { plan: "premium", interval: "month" }, locale);
  return fake.checkout.sessions.create.mock.calls[0][0];
};

describe("the Stripe checkout page", () => {
  it("is in French for someone using French, with the consent text in French", async () => {
    const params = await checkout("fr");
    expect(params.locale).toBe("fr");
    const message = params.custom_text.terms_of_service_acceptance.message as string;
    expect(message).toContain("[Conditions d’utilisation](https://2keevo.com/terms)");
    expect(message).toContain("[Politique d’abonnement](https://2keevo.com/subscription-policy)");
    expect(message).toContain("me rétracter dans les 14 jours suivant mon premier paiement");
    // The right of withdrawal can't be given up for a plan (L221-28 1°): never say it is lost.
    expect(message).not.toMatch(/perds|renonce|withdraw/);
    // Only the words change: the consent itself is still asked for.
    expect(params.consent_collection).toEqual({ terms_of_service: "required" });
  });

  it("in English: no language forced (Stripe picks by browser), the English consent text", async () => {
    for (const locale of ["en", undefined] as const) {
      fake.checkout.sessions.create.mockClear();
      const params = await checkout(locale);
      expect("locale" in params).toBe(false);
      expect(params.custom_text.terms_of_service_acceptance.message).toBe(
        "I agree to the [Terms of Service](https://2keevo.com/terms) and the [Subscription policy](https://2keevo.com/subscription-policy). " +
          "I ask for my plan to start immediately. I can withdraw within 14 days of my first payment and get a full refund."
      );
    }
  });
});

describe("the Stripe billing portal", () => {
  it("is in French for someone using French, and unchanged otherwise", async () => {
    await StripeService.portal(5, {}, "fr");
    expect(fake.billingPortal.sessions.create.mock.calls[0][0].locale).toBe("fr");
    fake.billingPortal.sessions.create.mockClear();
    await StripeService.portal(5, {}, "en");
    await StripeService.portal(5, {});
    for (const [params] of fake.billingPortal.sessions.create.mock.calls) expect("locale" in params).toBe(false);
  });
});
