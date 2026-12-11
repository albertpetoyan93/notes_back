import type { NextFunction, Request, Response } from "express";
import { translateMessage } from "../i18n/translateMessage";
import { requestLocale } from "../util/locale";

/**
 * Answers request errors in the language of the Accept-Language header. Handlers keep writing
 * English; a 4xx/5xx JSON body's `message` is looked up in the French catalog on the way out.
 * Nothing else in the body (status, code, fields) is touched, and neither is a success body.
 */
export const translateErrors = (req: Request, res: Response, next: NextFunction) => {
  // The admin app stays English, whatever the staff member's browser asks for.
  if (req.originalUrl?.startsWith("/api/admin")) return next();
  const locale = requestLocale(req);
  if (locale === "en") return next();
  const json = res.json.bind(res);
  res.json = (body?: unknown) => {
    if (res.statusCode >= 400 && body && typeof body === "object" && !Array.isArray(body) && typeof (body as { message?: unknown }).message === "string") {
      const message = translateMessage((body as { message: string }).message, locale);
      return json({ ...(body as object), message });
    }
    return json(body);
  };
  next();
};
