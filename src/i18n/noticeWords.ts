import type { Locale } from "../util/locale";
import { translateMessage } from "./translateMessage";
import { FR_NOTICES, FR_NOTICE_VALUES } from "./noticeWords.fr";

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DATE = new RegExp("^(" + EN_MONTHS.join("|") + ") ([0-9]{1,2}), ([0-9]{4})$");
// What device names look like (util/device.ts): "Chrome on Windows", never a free-text name.
const DEVICE = /^(Edge|Opera|Firefox|Chrome|Safari) on (iOS|Android|macOS|Windows|Linux)$/;

/** A value that stands inside a notice: a date, a device, or one of a few known words. Anything else is a name and stays. */
const translateValue = (value: string): string => {
  const known = translateMessage(value, "fr", FR_NOTICE_VALUES) as string;
  if (known !== value) return known;
  const date = DATE.exec(value);
  if (date) return `${date[2] === "1" ? "1er" : date[2]} ${MONTHS[EN_MONTHS.indexOf(date[1])]} ${date[3]}`;
  const device = DEVICE.exec(value);
  if (device) return `${device[1]} sur ${device[2]}`;
  return value;
};

/**
 * A notice (in the app or by email) in the person's language. Callers write the English sentence;
 * the catalog knows its French. A sentence nobody translated stays English.
 */
export const trNotice = (locale: Locale | undefined, english: string): string =>
  locale === "fr" ? (translateMessage(english, "fr", FR_NOTICES, translateValue) as string) : english;
