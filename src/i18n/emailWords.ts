import type { Locale } from "../util/locale";
import { translateMessage } from "./translateMessage";
import { FR_EMAIL, FR_GIVEN } from "./emailWords.fr";

/**
 * Words for customer emails. The English sentence is the key (so English can't drift from what it
 * always said); `{{1}}`, `{{2}}` mark the values. Every key used by an email must have French:
 * `missingEmailWords` collects the ones that don't, and a test sends every email in French and
 * expects it empty.
 */
export const missingEmailWords = new Set<string>();

const PLACEHOLDER = /\{\{(\d+)\}\}/g;

/** A fixed sentence, in the person's language, with its values put in as they are. */
export const tr = (locale: Locale | undefined, english: string, ...values: string[]): string => {
  let text = english;
  if (locale === "fr") {
    const french = FR_EMAIL[english];
    if (french === undefined) missingEmailWords.add(english);
    else text = french;
  }
  // A function replacer: a value containing "$&" or "{{2}}" is put in literally.
  return text.replace(PLACEHOLDER, (_whole, n) => values[Number(n) - 1] ?? "");
};

/**
 * English text that came from a caller (a security notice, a device name, a plan name), looked up in
 * its own catalog so a pattern here never rewrites an unrelated sentence. Unknown text stays as it is.
 */
export const trGiven = (locale: Locale | undefined, english: string, catalog: Record<string, string> = FR_GIVEN): string =>
  locale === "fr" ? (translateMessage(english, "fr", catalog) as string) : english;

export const words = (locale?: Locale) => (english: string, ...values: string[]) => tr(locale, english, ...values);

const NBSP = " ";
/** Text-mode quotes around a title: "Wi-Fi" in English, « Wi-Fi » in French. */
export const quoted = (locale: Locale | undefined, title: string) =>
  locale === "fr" ? `«${NBSP}${title}${NBSP}»` : `"${title}"`;

const tag = (locale?: Locale) => (locale === "fr" ? "fr-FR" : "en-US");

export const dateWords = (locale?: Locale) => ({
  /** 9 December 2026 */
  long: (date: Date) => date.toLocaleDateString(tag(locale), { month: "long", day: "numeric", year: "numeric" }),
  /** 9 December */
  short: (date: Date) => date.toLocaleDateString(tag(locale), { month: "long", day: "numeric" }),
  /** 9 Dec 2026, 14:30 UTC */
  stamp: (date: Date) =>
    `${date.toLocaleString(locale === "fr" ? "fr-FR" : "en-GB", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" })} UTC`,
  number: (n: number) => n.toLocaleString(tag(locale)),
});
