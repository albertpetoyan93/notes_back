import type { Locale } from "../util/locale";
import { FR_ERRORS, FR_ERROR_VALUES } from "./errorCatalog.fr";

type Pattern = { english: string; regex: RegExp; template: string; order: number[]; weight: number };

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PLACEHOLDER = /\{\{(\d+)\}\}/g;
/**
 * Longer than any sentence we write plus its names. A longer message can only come from what someone
 * typed, and matching it against every pattern costs time that grows with the square of its length:
 * it is passed through as it is.
 */
const MAX_LENGTH = 2000;

const build = (catalog: Record<string, string>) => {
  const exact = new Map<string, string>();
  const patterns: Pattern[] = [];
  for (const [english, french] of Object.entries(catalog)) {
    const order = [...english.matchAll(PLACEHOLDER)].map((m) => Number(m[1]));
    if (!order.length) {
      exact.set(english, french);
      continue;
    }
    const parts = english.split(/\{\{\d+\}\}/);
    // Group i of the regex holds placeholder number order[i].
    const regex = new RegExp(`^${parts.map(escapeRegex).join("(.+?)")}$`, "s");
    patterns.push({ english, regex, template: french, order, weight: parts.join("").length });
  }
  // The pattern with the most fixed text wins ("{{1}} is a member." before "{{1}}").
  patterns.sort((a, b) => b.weight - a.weight);
  return { exact, patterns };
};

const cache = new WeakMap<object, ReturnType<typeof build>>();
const indexOf = (catalog: Record<string, string>) => {
  let index = cache.get(catalog);
  if (!index) cache.set(catalog, (index = build(catalog)));
  return index;
};

const translateValue = (value: string, locale: Locale, valueCatalog?: Record<string, string> | ((value: string) => string)) =>
  !valueCatalog ? value : typeof valueCatalog === "function" ? valueCatalog(value) : (translateMessage(value, locale, valueCatalog) as string);

/** Exact words only: a value not in the list is put in as it is. */
const exactWords = (words: Record<string, string> | undefined) => (words ? (value: string) => words[value] ?? value : undefined);

/** French for a server message; anything unknown (and every non-string) comes back unchanged. */
export const translateMessage = (
  message: unknown,
  locale: Locale,
  catalog: Record<string, string> = FR_ERRORS,
  /** Words that may stand where a `{{n}}` goes ("a member", "view"); other values are put in as they are. */
  valueCatalog?: Record<string, string> | ((value: string) => string)
): unknown => {
  if (locale === "en" || typeof message !== "string" || message.length > MAX_LENGTH) return message;
  const { exact, patterns } = indexOf(catalog);
  const direct = exact.get(message);
  if (direct !== undefined) return direct;
  for (const { english, regex, template, order } of patterns) {
    const match = regex.exec(message);
    if (!match) continue;
    // The error catalog's own words for this message (a plan name), unless the caller gave some.
    const words = valueCatalog ?? (catalog === FR_ERRORS ? exactWords(FR_ERROR_VALUES[english]) : undefined);
    const values = new Map<number, string>();
    order.forEach((number, i) =>
      values.set(number, translateValue(match[i + 1], locale, words))
    );
    // A function replacer: the captured text is inserted literally ($1, $& and so on mean nothing).
    return template.replace(PLACEHOLDER, (_whole, number) => values.get(Number(number)) ?? "");
  }
  return message;
};
