import { CookieOptions, Response } from "express";

export const ACCESS_COOKIE = "access_token";
export const REFRESH_COOKIE = "refresh_token";

export const ACCESS_MAX_AGE_MS = 15 * 60 * 1000;
/** The vault app's refresh cookie by default: a web sign-in ends after 12 hours without use (F18).
 * A person may choose longer (users.webSessionHours); the session passes its own length. */
export const REFRESH_MAX_AGE_MS = 12 * 60 * 60 * 1000;

function baseOptions(): CookieOptions {
  const options: CookieOptions = {
    httpOnly: true,
    secure: process.env.SECURE_COOKIE === "true",
    sameSite: "lax",
  };

  const domain = process.env.COOKIE_DOMAIN;
  if (domain && domain !== "localhost") {
    options.domain = domain;
  }

  return options;
}

export function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string | null,
  refreshMaxAgeMs: number = REFRESH_MAX_AGE_MS
) {
  res.cookie(ACCESS_COOKIE, accessToken, {
    ...baseOptions(),
    maxAge: ACCESS_MAX_AGE_MS,
    path: "/",
  });
  // Null: the browser already holds the newest refresh token (rotation grace).
  if (!refreshToken) return;
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...baseOptions(),
    maxAge: refreshMaxAgeMs,
    path: "/api/auth",
  });
}

export function clearAuthCookies(res: Response) {
  const options = baseOptions();
  res.clearCookie(ACCESS_COOKIE, { ...options, path: "/" });
  res.clearCookie(REFRESH_COOKIE, { ...options, path: "/api/auth" });
}
