import type { EN_PAGES } from "./pageWords.en";

/** French for the small server pages. Same keys as the English: the type checks it. */
export const FR_PAGES: Record<keyof typeof EN_PAGES, string> = {
  breachLinkBad:
    "Ce lien ne fonctionne pas. Vous pouvez désactiver les e-mails d’alerte de fuite de données dans 2keevo, sous Paramètres › Sécurité.",
  breachDone:
    "C’est fait : vous ne recevrez plus d’e-mails d’alerte de fuite de données. Les alertes s’affichent toujours dans votre coffre, et vous pouvez réactiver les e-mails sous Paramètres › Sécurité.",
  newsLinkBad: "Ce lien ne fonctionne pas. Écrivez au support et nous arrêterons les nouveautés produit pour vous.",
  newsDone:
    "C’est fait : vous ne recevrez plus les nouveautés de 2keevo. Les e-mails concernant votre compte et la sécurité continuent d’arriver.",
};
