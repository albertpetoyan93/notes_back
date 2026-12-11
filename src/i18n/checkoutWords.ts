import type { Locale } from "../util/locale";

/**
 * The consent shown on Stripe's checkout page. A 2keevo plan is a digital service that isn't fully
 * performed within 14 days, so the buyer can't give up the right of withdrawal (Code de la
 * consommation L221-25 and L221-28 1°): they ask for the plan to start now and keep the right, and we
 * refund in full on withdrawal within 14 days of the first payment. Legal wording: the French is on
 * the list for review (docs/plans/french-review-server.md).
 */
export const consentText = (locale: Locale | undefined, site: string) =>
  locale === "fr"
    ? `J’accepte les [Conditions d’utilisation](${site}/terms) et la [Politique d’abonnement](${site}/subscription-policy). ` +
      "Je demande que mon abonnement commence immédiatement. Je peux me rétracter dans les 14 jours suivant mon premier paiement et obtenir un remboursement intégral."
    : `I agree to the [Terms of Service](${site}/terms) and the [Subscription policy](${site}/subscription-policy). ` +
      "I ask for my plan to start immediately. I can withdraw within 14 days of my first payment and get a full refund.";
