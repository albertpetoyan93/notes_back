import { NextFunction, Request, Response, Router } from "express";
import isAuth from "@src/middlwares/isAuth";
import { renderPage } from "@src/i18n/pageWords";
import BreachDigestService, { checkUnsubscribeToken } from "@src/services/BreachDigestService";
import { localeForPage } from "@src/util/locale";

// Breach alerts, phase 3: the opt-in weekly breach email.
//   GET  /api/breach-digest              (signed in) -> { enabled }
//   PUT  /api/breach-digest { enabled }  (signed in)
//   GET  /api/breach-digest/unsubscribe?u=&t=   the email's link (signed, no sign-in needed)
//   POST /api/breach-digest/unsubscribe?u=&t=   one-click unsubscribe from the mail app (RFC 8058)
const router = Router();
type AuthRequest = Request & { user?: { userId: number } };

router.get("/", isAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    res.json({ enabled: await BreachDigestService.isOn(req.user!.userId) });
  } catch (e) {
    next(e);
  }
});

router.put("/", isAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (typeof req.body?.enabled !== "boolean") {
      res.status(400).json({ message: "Send { enabled: true | false }." });
      return;
    }
    await BreachDigestService.set(req.user!.userId, req.body.enabled);
    res.json({ enabled: req.body.enabled });
  } catch (e) {
    next(e);
  }
});

const unsubscribe = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = Number(req.query.u);
    const token = String(req.query.t || "");
    if (!checkUnsubscribeToken(userId, token)) {
      res.status(400).type("html").send(renderPage(await localeForPage(null, req.get("accept-language")), "breachLinkBad"));
      return;
    }
    await BreachDigestService.set(userId, false);
    res.type("html").send(renderPage(await localeForPage(userId, req.get("accept-language")), "breachDone"));
  } catch (e) {
    next(e);
  }
};

router.get("/unsubscribe", unsubscribe);
router.post("/unsubscribe", unsubscribe);

export default router;
