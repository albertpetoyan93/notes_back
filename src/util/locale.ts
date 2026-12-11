
/** The languages the product comes in. English is the fallback. */
export type Locale = "en" | "fr";

/** Exactly "en" or "fr", else null. */
export const asLocale = (value: unknown): Locale | null => (value === "en" || value === "fr" ? value : null);

type Env = { NODE_ENV?: string; FRENCH_ENABLED?: string };

/** French is on in development and tests; in production only with FRENCH_ENABLED=true. */
export const frenchEnabled = (env: Env = process.env as Env): boolean =>
  env.NODE_ENV !== "production" || env.FRENCH_ENABLED === "true";

/** The best supported language of an Accept-Language header, by weight; English for anything else. */
export const localeFromHeader = (header: string | undefined, env: Env = process.env as Env): Locale => {
  if (!frenchEnabled(env) || typeof header !== "string") return "en";
  let best: Locale = "en";
  let bestWeight = 0;
  for (const part of header.slice(0, 500).split(",")) {
    const [tag, ...params] = part.trim().split(";");
    const language = tag.trim().toLowerCase().split("-")[0];
    const found = asLocale(language);
    if (!found) continue;
    let weight = 1;
    const q = params.map((p) => p.trim()).find((p) => p.toLowerCase().startsWith("q="));
    if (q) {
      weight = Number(q.slice(2));
      if (!Number.isFinite(weight)) weight = 0;
    }
    // The first of equal weights wins, so "en,fr" is English and "fr,en" is French.
    if (weight > bestWeight) {
      best = found;
      bestWeight = weight;
    }
  }
  return best;
};

/** The language of a request, from its Accept-Language header. */
export const requestLocale = (req: { get(name: string): string | undefined }): Locale =>
  localeFromHeader(req.get("accept-language"));

/** A user's saved language, English when none or while French is off. */
export const localeForUser = (user: { locale?: string | null } | null | undefined, env: Env = process.env as Env): Locale =>
  frenchEnabled(env) ? (asLocale(user?.locale) ?? "en") : "en";

/** The language of whoever has this email address; `fallback` (say, the inviter's language) when there is no account. */
export const localeForEmail = async (email: string, fallback?: Locale, env: Env = process.env as Env): Promise<Locale> => {
  if (!frenchEnabled(env)) return "en";
  try {
    // Loaded when needed: the pure helpers above must work where the database is not set up.
    const { userByEmail } = await import("./userByEmail");
    const user = await userByEmail(email, ["locale"]);
    // An account that never chose a language keeps English; the fallback is for addresses with no account.
    return user ? (asLocale(user.locale) ?? "en") : (fallback ?? "en");
  } catch {
    return "en";
  }
};

/** The language of the person with this id (the one who invites, for example); English when unknown. */
export const localeForUserId = async (id: number, env: Env = process.env as Env): Promise<Locale> => {
  if (!frenchEnabled(env)) return "en";
  try {
    const { default: User } = await import("../models/User");
    return localeForUser(await User.findByPk(id, { attributes: ["locale"] }), env);
  } catch {
    return "en";
  }
};

/**
 * The language of a page opened from an email link: the saved language of the person the (valid) link
 * is for, else the browser's. `userId` is null when the link isn't valid: then only the browser counts.
 */
export const localeForPage = async (userId: number | null, acceptLanguage: string | undefined, env: Env = process.env as Env): Promise<Locale> => {
  if (!frenchEnabled(env)) return "en";
  if (userId !== null) {
    try {
      const { default: User } = await import("../models/User");
      const saved = asLocale((await User.findByPk(userId, { attributes: ["locale"] }))?.locale);
      if (saved) return saved;
    } catch {
      // The page still works; it falls back to the browser's language.
    }
  }
  return localeFromHeader(acceptLanguage, env);
};
