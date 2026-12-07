/**
 * Usernames for sign-ups that don't ask for one (the short sign-up form, Dec 2026).
 * Made from the part of the email before "@": lower case, letters, digits, dot, dash and
 * underscore only, 3 to 30 characters, with a 4-digit number added when it is taken.
 */

const MIN = 3;
const MAX = 30;

export function usernameBase(email: string): string {
  const local = String(email || "").split("@")[0].toLowerCase();
  let base = local.replace(/[^a-z0-9._-]/g, "").replace(/^[._-]+|[._-]+$/g, "").slice(0, MAX);
  if (!base) base = "user";
  if (base.length < MIN) base = `${base}user`;
  return base;
}

/** A username nobody has yet. `isTaken` checks the database (injected for tests). */
export async function usernameFromEmail(
  email: string,
  isTaken: (username: string) => Promise<boolean>,
  random: () => number = Math.random,
): Promise<string> {
  const base = usernameBase(email);
  if (!(await isTaken(base))) return base;
  for (let tries = 0; tries < 20; tries++) {
    const candidate = `${base.slice(0, MAX - 4)}${Math.floor(1000 + random() * 9000)}`;
    if (!(await isTaken(candidate))) return candidate;
  }
  return `${base.slice(0, MAX - 13)}${Date.now()}`;
}
