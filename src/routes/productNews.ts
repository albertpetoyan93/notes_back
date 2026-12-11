import { NextFunction, Request, Response, Router } from "express";
import { renderPage } from "@src/i18n/pageWords";
import AnnouncementService, { checkNewsToken } from "@src/services/AnnouncementService";
import { localeForPage } from "@src/util/locale";

// Product-news emails (announcements to existing users).
//   GET  /api/product-news/unsubscribe?u=&t=   the email's link (signed, no sign-in needed)
//   POST /api/product-news/unsubscribe?u=&t=   one-click unsubscribe from the mail app (RFC 8058)
const router = Router();

const unsubscribe = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = Number(req.query.u);
    if (!checkNewsToken(userId, String(req.query.t || ""))) {
      res.status(400).type("html").send(renderPage(await localeForPage(null, req.get("accept-language")), "newsLinkBad"));
      return;
    }
    await AnnouncementService.setProductNews(userId, false);
    res.type("html").send(renderPage(await localeForPage(userId, req.get("accept-language")), "newsDone"));
  } catch (e) {
    next(e);
  }
};

router.get("/unsubscribe", unsubscribe);
router.post("/unsubscribe", unsubscribe);

export default router;
