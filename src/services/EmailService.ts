import logger from "jet-logger";
import nodemailer from "nodemailer";
import EnvVars from "../common/EnvVars";
import { dateWords, quoted, trGiven, words } from "../i18n/emailWords";
import { trNotice } from "../i18n/noticeWords";
import type { Locale } from "../util/locale";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Every email takes the recipient's language; none given (or French off) means English. */
type Lang = { locale?: Locale };

class EmailService {
  isConfigured() {
    return Boolean(EnvVars.Mail.Host && EnvVars.Mail.From);
  }

  private transport() {
    return nodemailer.createTransport({
      host: EnvVars.Mail.Host,
      port: EnvVars.Mail.Port,
      secure: EnvVars.Mail.Secure,
      auth: EnvVars.Mail.User
        ? { user: EnvVars.Mail.User, pass: EnvVars.Mail.Password }
        : undefined,
      // Nodemailer waits up to 2 minutes to connect and 10 for a reply by default;
      // a stuck mail server should fail fast instead of holding a request open.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
    });
  }

  /** Account-safety emails come from the security address, so a "that wasn't me" reply reaches it. */
  private securityFrom() {
    return EnvVars.Mail.SecurityFrom || EnvVars.Mail.From;
  }

  private async deliver(
    to: string,
    subject: string,
    text: string,
    html: string,
    from: string = EnvVars.Mail.From,
    headers?: Record<string, string>,
  ) {
    if (!this.isConfigured()) {
      logger.info(
        `Email skipped (SMTP is not configured). To: ${to}. ${subject}`,
      );
      return false;
    }
    try {
      await this.transport().sendMail({
        from,
        to,
        subject,
        text,
        html,
        ...(headers ? { headers } : {}),
      });
      return true;
    } catch (error) {
      logger.err(`Failed to send email to ${to}: ${error}`);
      throw Object.assign(new Error("Could not send the email"), {
        status: 502,
      });
    }
  }

  /** The link that accepts a company invite: the token in it is needed to join. */
  companyInviteLink(companyId: number, token: string) {
    const origin = EnvVars.FrontendOrigin || "http://localhost:5173";
    return `${origin}/invite?company=${companyId}&token=${encodeURIComponent(token)}`;
  }



  async sendCompanyInvite(input: Lang & {
    to: string;
    companyId: number;
    companyName: string;
    /** Single-use; only whoever reads this inbox can accept. */
    token: string;
  }) {
    const t = words(input.locale);
    const link = this.companyInviteLink(input.companyId, input.token);
    const companyName = input.companyName || t("A Company");
    const subject = t("Invitation to join {{1}} on 2keevo", companyName);
    const note = t(
      "Note: This invitation will expire in 14 days. If you don't have a 2keevo account yet, please sign up using this email address first."
    );
    const text = [
      t("You have been invited to join {{1}} on 2keevo.", companyName),
      "",
      t("Click below to accept the invitation and access your workspace."),
      "",
      link,
      "",
      note,
    ].join("\n");
    const safeName = escapeHtml(companyName);
    const safeLink = escapeHtml(link);
    const html = `<div style="font-family:Segoe UI,sans-serif;color:#1f2937;line-height:1.5;">
<p style="margin:0 0 16px;">${t("You have been invited to join {{1}} on 2keevo.", `<strong>${safeName}</strong>`)}</p>
<p style="margin:0 0 16px;">${t("Click below to accept the invitation and access your workspace.")}</p>
<p style="margin:0 0 20px;"><a href="${safeLink}" style="display:inline-block;background:#1677ff;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;">${t("Open Invite")}</a></p>
<p style="margin:0;color:#6b7280;font-size:13px;">${note}</p>
</div>`;
    return this.deliver(input.to, subject, text, html);
  }

  async sendNoteShare(input: Lang & { to: string; noteTitle: string; companyId?: number | null }) {
    const t = words(input.locale);
    const origin = EnvVars.FrontendOrigin || "http://localhost:5173";
    const link = input.companyId
      ? `${origin}/company/${input.companyId}`
      : `${origin}/notes`;
    // End-to-end items have no title on the server: the email doesn't name them.
    const named = input.noteTitle ? quoted(input.locale, input.noteTitle) : t("An item");
    const subject = t("A note was shared with you on 2keevo");
    const text = [t("{{1}} has been shared with you on 2keevo.", named), "", t("Click below to open it."), "", link].join("\n");
    const safeTitle = input.noteTitle ? escapeHtml(input.noteTitle) : t("An item");
    const safeLink = escapeHtml(link);
    const htmlSentence = t("{{1}} has been shared with you on 2keevo.", `<strong>${safeTitle}</strong>`);
    const html = `<div style="font-family:Segoe UI,sans-serif;color:#1f2937;line-height:1.5;">
<p style="margin:0 0 16px;">${htmlSentence}</p>
<p style="margin:0 0 16px;">${t("Click below to open it.")}</p>
<p style="margin:0;"><a href="${safeLink}" style="display:inline-block;background:#1677ff;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;">${t("Open Note")}</a></p>
</div>`;
    return this.deliver(input.to, subject, text, html);
  }

  /** A new account confirms its address (single-use link, 24 h). */
  async sendEmailConfirmation(input: Lang & { to: string; token: string }) {
    const t = words(input.locale);
    const origin = EnvVars.FrontendOrigin || "http://localhost:5173";
    const link = `${origin}/auth/confirm-email?token=${encodeURIComponent(input.token)}`;
    const subject = t("Confirm your email for 2keevo");
    const why = t(
      "Confirm this email address for your 2keevo account. Until you do, you can't receive invites or shares sent to it. Please confirm within 7 days: an unconfirmed account with nothing in it is removed after that."
    );
    const ignore = t("The link works once, for 24 hours. If you didn't sign up, ignore this email: the account is removed after 7 days.");
    const text = [why, "", link, "", ignore].join("\n");
    const html = `<div style="font-family:Segoe UI,sans-serif;color:#1f2937;line-height:1.5;">
<p style="margin:0 0 16px;">${why}</p>
<p style="margin:0 0 20px;"><a href="${escapeHtml(link)}" style="display:inline-block;background:#6d5efc;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;">${t("Confirm my email")}</a></p>
<p style="margin:0;color:#6b7280;font-size:13px;">${ignore}</p>
</div>`;
    return this.deliver(input.to, subject, text, html);
  }

  /**
   * Asked for a password reset on an end-to-end account: the recovery key first;
   * without it, a single-use link that resets the account (personal items are lost).
   */
  async sendAccountResetLink(input: Lang & { to: string; token: string }) {
    const t = words(input.locale);
    const origin = EnvVars.FrontendOrigin || "http://localhost:5173";
    const recover = `${origin}/auth/recover`;
    const link = `${origin}/auth/reset-account?token=${encodeURIComponent(input.token)}`;
    const subject = t("About resetting your 2keevo master password");
    const asked = t("We received a request to reset your 2keevo password.");
    const e2e = t(
      "Your account uses a master password (end-to-end encryption). 2keevo can't read your vault, so it can't reset it for you. Your company can't either."
    );
    const ignore = t("If you did not ask for this, ignore this email. Nothing has changed.");
    const text = [
      asked,
      "",
      e2e,
      "",
      t("If you have your recovery key, use it: nothing is lost. {{1}}", recover),
      "",
      t(
        "Lost your recovery key too? This link resets your account: you choose a new master password, your personal items are deleted for good, and your company access comes back from your company. It works once, for 1 hour:"
      ),
      link,
      "",
      ignore,
    ].join("\n");
    const html = `<div style="font-family:Segoe UI,sans-serif;color:#1f2937;line-height:1.5;">
<p style="margin:0 0 16px;">${asked}</p>
<p style="margin:0 0 16px;">${e2e}</p>
<p style="margin:0 0 16px;"><a href="${escapeHtml(recover)}" style="display:inline-block;background:#6d5efc;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;">${t("Use your recovery key")}</a> ${t("(nothing is lost)")}</p>
<p style="margin:0 0 16px;">${t(
      "Lost your recovery key too? This link resets your account: you choose a new master password, your {{1}}, and your company access comes back from your company. It works once, for 1 hour.",
      `<strong>${t("personal items are deleted for good")}</strong>`
    )}</p>
<p style="margin:0 0 16px;"><a href="${escapeHtml(link)}">${t("Reset my account")}</a></p>
<p style="margin:0;color:#6b7280;font-size:13px;">${ignore}</p>
</div>`;
    return this.deliver(input.to, subject, text, html, this.securityFrom());
  }

  /** Asked for a password reset on an end-to-end account: what works instead. */
  async sendMasterPasswordHelp(input: Lang & { to: string }) {
    const t = words(input.locale);
    const origin = EnvVars.FrontendOrigin || "http://localhost:5173";
    const link = `${origin}/auth/recover`;
    const subject = t("About resetting your 2keevo master password");
    const asked = t("We received a request to reset your 2keevo password.");
    const e2e = t(
      "Your account uses a master password (end-to-end encryption). 2keevo can't read your vault, so it can't be reset by email."
    );
    const company = t("Your company can't reset it either: your recovery key is the only way back.");
    const text = [
      asked,
      "",
      e2e,
      "",
      t("Use your recovery key: {{1}}", link),
      company,
      "",
      t("If you did not ask for this, you can ignore this email. Nothing has changed."),
    ].join("\n");
    const safeLink = escapeHtml(link);
    const html = `<div style="font-family:Segoe UI,sans-serif;color:#1f2937;line-height:1.5;">
<p style="margin:0 0 16px;">${asked}</p>
<p style="margin:0 0 16px;">${e2e}</p>
<p style="margin:0 0 16px;"><a href="${safeLink}" style="display:inline-block;background:#6d5efc;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;">${t("Use your recovery key")}</a></p>
<p style="margin:0 0 16px;">${company}</p>
<p style="margin:0;color:#6b7280;font-size:13px;">${t("If you did not ask for this, you can ignore this email. Nothing has changed.")}</p>
</div>`;
    return this.deliver(input.to, subject, text, html, this.securityFrom());
  }

  async sendNewSignIn(input: Lang & {
    to: string;
    /** "Chrome on Windows" or "an unknown device". */
    device: string;
    /** "with your password", "with a passkey" or "in the browser extension". */
    how: string;
    ip: string | null;
    time: Date;
  }) {
    const t = words(input.locale);
    const origin = EnvVars.FrontendOrigin || "http://localhost:5173";
    const link = `${origin}/settings/security`;
    const device = trGiven(input.locale, input.device);
    const facts: [string, string][] = [
      [t("Device"), device],
      [t("How"), trGiven(input.locale, input.how)],
      [t("When"), dateWords(input.locale).stamp(input.time)],
      ...(input.ip ? [[t("IP address"), input.ip] as [string, string]] : []),
    ];
    const subject = t("New sign-in to 2keevo from {{1}}", device);
    const text = [
      t("Your 2keevo account was just signed in from a device it hasn't seen before."),
      "",
      ...facts.map(([label, value]) => t("{{1}}: {{2}}", label, value)),
      "",
      t("If this was you, there is nothing to do."),
      t("If it wasn't, change your password and sign out the other devices:"),
      "",
      link,
    ].join("\n");
    const safeLink = escapeHtml(link);
    const rows = facts
      .map(
        ([label, value]) =>
          `<tr><td style="padding:2px 16px 2px 0;color:#6b7280;">${escapeHtml(label)}</td><td style="padding:2px 0;">${escapeHtml(value)}</td></tr>`
      )
      .join("");
    const html = `<div style="font-family:Segoe UI,sans-serif;color:#1f2937;line-height:1.5;">
<p style="margin:0 0 16px;">${t("Your 2keevo account was just signed in from a device it hasn't seen before.")}</p>
<table style="margin:0 0 16px;border-collapse:collapse;font-size:14px;">${rows}</table>
<p style="margin:0 0 16px;">${t("If this was you, there is nothing to do. If it wasn't, change your password and sign out the other devices.")}</p>
<p style="margin:0;"><a href="${safeLink}" style="display:inline-block;background:#6d5efc;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;">${t("Security settings")}</a></p>
</div>`;
    return this.deliver(input.to, subject, text, html, this.securityFrom());
  }

  /**
   * A short "this changed on your account" email with a link to Security settings.
   * `what` is the English sentence the caller also records; it is put into the person's language here.
   */
  async sendSecurityNotice(input: Lang & { to: string; what: string }) {
    const t = words(input.locale);
    const origin = EnvVars.FrontendOrigin || "http://localhost:5173";
    const link = `${origin}/settings/security`;
    const what = trNotice(input.locale, input.what);
    const subject = t("A security change on your 2keevo account");
    const text = [what, "", t("If this wasn't you, contact us and review your security settings:"), "", link].join("\n");
    const html = `<div style="font-family:Segoe UI,sans-serif;color:#1f2937;line-height:1.5;">
<p style="margin:0 0 16px;">${escapeHtml(what)}</p>
<p style="margin:0 0 16px;">${t("If this wasn't you, review your security settings right away.")}</p>
<p style="margin:0;"><a href="${escapeHtml(link)}" style="display:inline-block;background:#6d5efc;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;">${t("Security settings")}</a></p>
</div>`;
    return this.deliver(input.to, subject, text, html, this.securityFrom());
  }

  /**
   * Breach alerts, phase 3: the weekly list of big new breaches (opt-in). The same for everyone;
   * the vault shows whether one concerns you. One-click unsubscribe (RFC 8058) in the headers.
   */
  async sendBreachDigest(input: Lang & {
    to: string;
    breaches: { title: string; domain: string; breachDate: string | null; pwnCount: number; dataClasses: string[] }[];
    unsubscribeUrl: string;
  }) {
    const t = words(input.locale);
    const dates = dateWords(input.locale);
    const origin = EnvVars.FrontendOrigin || "http://localhost:5173";
    const vault = `${origin.split(",")[0].trim().replace(/\/$/, "")}/?health=1`;
    const n = input.breaches.length;
    const subject = n === 1 ? t("Breach alert: {{1}}", input.breaches[0].title) : t("Breach alerts: {{1}} sites this week", String(n));
    const line = (b: (typeof input.breaches)[number]) => {
      const what = b.dataClasses.includes("Passwords") ? t("passwords and account details") : t("account details");
      const when = b.breachDate ? ` (${b.breachDate})` : "";
      return t("{{1}}, {{2}}{{3}}: {{4}} accounts, {{5}}", b.title, b.domain, when, dates.number(b.pwnCount), what);
    };
    const intro = n === 1 ? t("A big website reported a breach this week:") : t("Big websites that reported a breach this week:");
    const advice = t(
      "Open 2keevo to see if any of your logins are affected. Your vault checks this on your device, so we don't know which sites you use."
    );
    const source = t("Breach data from Have I Been Pwned.");
    const text = [
      intro,
      "",
      ...input.breaches.map((b) => `- ${line(b)}`),
      "",
      advice,
      "",
      vault,
      "",
      source,
      t("Stop these emails: {{1}}", input.unsubscribeUrl),
    ].join("\n");
    const html = `<div style="font-family:Segoe UI,sans-serif;color:#1f2937;line-height:1.5;">
<p style="margin:0 0 12px;">${intro}</p>
<ul style="margin:0 0 16px;padding-left:20px;">${input.breaches.map((b) => `<li style="margin:0 0 6px;">${escapeHtml(line(b))}</li>`).join("")}</ul>
<p style="margin:0 0 16px;">${advice}</p>
<p style="margin:0 0 20px;"><a href="${escapeHtml(vault)}" style="display:inline-block;background:#6d5efc;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;">${t("Check my vault")}</a></p>
<p style="margin:0;color:#6b7280;font-size:12px;">${source} <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:#6b7280;">${t("Stop these emails")}</a>.</p>
</div>`;
    return this.deliver(input.to, subject, text, html, this.securityFrom(), {
      "List-Unsubscribe": `<${input.unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  }

  /** A product announcement to an existing user (AnnouncementService), with a one-click opt-out. */
  async sendAnnouncement(input: Lang & { campaign: "breach-alerts"; to: string; unsubscribeUrl: string }) {
    const t = words(input.locale);
    const origin = (EnvVars.FrontendOrigin || "http://localhost:5173").split(",")[0].trim().replace(/\/$/, "");
    const vault = `${origin}/?health=1`;
    const settings = `${origin}/settings/security`;
    const leakCheck = "https://2keevo.com/password-leak-check";
    const subject = t("New in 2keevo: free breach alerts");
    const intro = t("2keevo now warns you when a website you have a login on reports a data breach.");
    const points = [
      t("A banner in your vault and a \"Site breached\" label on that login."),
      t("A note from the browser extension when you open the site."),
      t("One tap makes a strong new password."),
    ];
    const how = t(
      "It's free on every plan. Your vault compares Have I Been Pwned's public list of breached websites with your logins on your device, so we never learn which sites you use."
    );
    const email = t("Want an email when big websites are breached? Turn it on in Settings › Security (at most once a week).");
    const openVault = t("Open your vault:");
    const leak = t("Check any password for leaks, free and private:");
    const hi = t("Hi,");
    const team = t("The 2keevo team");
    const text = [
      hi, "", intro, "", ...points.map((p) => `- ${p}`), "", how, "", `${openVault} ${vault}`, "",
      `${email} ${settings}`, "", `${leak} ${leakCheck}`, "",
      team, "", `${t("Don't want product news?")} ${input.unsubscribeUrl}`,
    ].join("\n");
    const html = `<div style="font-family:Segoe UI,sans-serif;color:#1f2937;line-height:1.5;">
<p style="margin:0 0 12px;">${hi}</p>
<p style="margin:0 0 12px;">${escapeHtml(intro)}</p>
<ul style="margin:0 0 16px;padding-left:20px;">${points.map((p) => `<li style="margin:0 0 6px;">${escapeHtml(p)}</li>`).join("")}</ul>
<p style="margin:0 0 16px;">${escapeHtml(how)}</p>
<p style="margin:0 0 20px;"><a href="${escapeHtml(vault)}" style="display:inline-block;background:#6d5efc;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;">${t("Open my vault")}</a></p>
<p style="margin:0 0 12px;">${escapeHtml(email)} <a href="${escapeHtml(settings)}">${t("Settings › Security")}</a></p>
<p style="margin:0 0 16px;">${leak} <a href="${leakCheck}">2keevo.com/password-leak-check</a></p>
<p style="margin:0 0 20px;">${team}</p>
<p style="margin:0;color:#6b7280;font-size:12px;">${t("You're getting this because you have a 2keevo account.")} <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:#6b7280;">${t("No more product news")}</a>.</p>
</div>`;
    return this.deliver(input.to, subject, text, html, EnvVars.Mail.From, {
      "List-Unsubscribe": `<${input.unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  }

  /** Support asked to turn off 2FA; nothing changes unless the user confirms. */
  async sendRemoveTwoFactorConfirm(input: Lang & { to: string; link: string; expiresAt: Date }) {
    const t = words(input.locale);
    const until = dateWords(input.locale).stamp(input.expiresAt);
    const subject = t("Confirm turning off two-step sign-in on 2keevo");
    const asked = t("2keevo support asked to turn off two-step sign-in for your account.");
    const how = t(
      "To turn it off, open the link below and confirm. You'll be signed out on every device. The link is valid for 24 hours (until {{1}}).",
      until
    );
    const ignore = t("If you didn't ask 2keevo support for this, ignore this email and nothing will change.");
    const text = [asked, "", how, "", input.link, "", ignore].join("\n");
    const html = `<div style="font-family:Segoe UI,sans-serif;color:#1f2937;line-height:1.5;">
<p style="margin:0 0 16px;">${escapeHtml(asked)}</p>
<p style="margin:0 0 16px;">${escapeHtml(how)}</p>
<p style="margin:0 0 20px;"><a href="${escapeHtml(input.link)}" style="display:inline-block;background:#6d5efc;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;">${t("Review the request")}</a></p>
<p style="margin:0;color:#6b7280;font-size:13px;">${escapeHtml(ignore)}</p>
</div>`;
    return this.deliver(input.to, subject, text, html, this.securityFrom());
  }

  async sendTwoFactorChanged(input: Lang & { to: string; enabled: boolean }) {
    const t = words(input.locale);
    const origin = EnvVars.FrontendOrigin || "http://localhost:5173";
    const link = `${origin}/settings/security`;
    const state = input.enabled ? t("turned on") : t("turned off");
    const subject = t("Two-factor authentication was {{1}} on 2keevo", state);
    const text = [
      t("Two-factor authentication was {{1}} for your 2keevo account.", state),
      "",
      t("If this was not you, reset your password right away and review your security settings:"),
      "",
      link,
    ].join("\n");
    const safeLink = escapeHtml(link);
    const html = `<div style="font-family:Segoe UI,sans-serif;color:#1f2937;line-height:1.5;">
<p style="margin:0 0 16px;">${t("Two-factor authentication was {{1}} for your 2keevo account.", `<strong>${state}</strong>`)}</p>
<p style="margin:0 0 16px;">${t("If this was not you, reset your password right away and review your security settings.")}</p>
<p style="margin:0;"><a href="${safeLink}" style="display:inline-block;background:#6d5efc;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;">${t("Security settings")}</a></p>
</div>`;
    return this.deliver(input.to, subject, text, html, this.securityFrom());
  }

  /** "Your Premium trial" / "Acme's Team trial", in the person's language. */
  private trialOf(locale: Locale | undefined, planName: string, companyName?: string | null) {
    const t = words(locale);
    const plan = trGiven(locale, planName);
    return companyName ? t("{{1}}'s {{2}} trial", companyName, plan) : t("Your {{1}} trial", plan);
  }

  /** A trial ends in a few days; nothing is charged either way. */
  async sendTrialEnding(input: Lang & { to: string; planName: string; endsAt: Date; companyName?: string | null }) {
    const t = words(input.locale);
    const origin = EnvVars.FrontendOrigin || "http://localhost:5173";
    const link = `${origin}/settings/billing`;
    const plan = trGiven(input.locale, input.planName);
    const day = dateWords(input.locale).short(input.endsAt);
    const what = this.trialOf(input.locale, input.planName, input.companyName);
    const subject = t("{{1}} ends on {{2}}", what, day);
    const nothing = t(
      "Nothing will be charged. If you don't subscribe, the account moves to the Free plan and every item stays where it is."
    );
    const text = [
      t("{{1}} on 2keevo ends on {{2}}.", what, day),
      "",
      nothing,
      "",
      t("{{1}}: {{2}}", t("Keep {{1}}", plan), link),
    ].join("\n");
    const html = `<div style="font-family:Segoe UI,sans-serif;color:#1f2937;line-height:1.5;">
<p style="margin:0 0 16px;">${t("{{1}} on 2keevo ends on {{2}}.", escapeHtml(what), `<strong>${escapeHtml(day)}</strong>`)}</p>
<p style="margin:0 0 16px;">${nothing}</p>
<p style="margin:0;"><a href="${escapeHtml(link)}" style="display:inline-block;background:#6d5efc;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;">${t("Keep {{1}}", escapeHtml(plan))}</a></p>
</div>`;
    return this.deliver(input.to, subject, text, html);
  }

  /** A trial ended without a subscription: back on Free, nothing deleted. */
  async sendTrialEnded(input: Lang & { to: string; planName: string; companyName?: string | null }) {
    const t = words(input.locale);
    const origin = EnvVars.FrontendOrigin || "http://localhost:5173";
    const link = `${origin}/settings/billing`;
    const what = this.trialOf(input.locale, input.planName, input.companyName);
    const subject = t("{{1}} has ended", what);
    const ended = t("{{1}} on 2keevo has ended, and the account is on the Free plan now.", what);
    const kept = t("Nothing was deleted. Collections and shares over the Free limits keep working; you just can't add new ones.");
    const text = [ended, "", kept, "", t("Subscribe any time: {{1}}", link)].join("\n");
    const html = `<div style="font-family:Segoe UI,sans-serif;color:#1f2937;line-height:1.5;">
<p style="margin:0 0 16px;">${t("{{1}} on 2keevo has ended, and the account is on the Free plan now.", escapeHtml(what))}</p>
<p style="margin:0 0 16px;">${kept}</p>
<p style="margin:0;"><a href="${escapeHtml(link)}" style="display:inline-block;background:#6d5efc;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;">${t("See plans")}</a></p>
</div>`;
    return this.deliver(input.to, subject, text, html);
  }

  /** Staff gave free access from the admin app (Premium or Family for a person, Team for a company). */
  async sendComplimentaryGiven(input: Lang & { to: string; planName: string; endsAt: Date; companyName?: string | null }) {
    const t = words(input.locale);
    const day = dateWords(input.locale).long(input.endsAt);
    const plan = trGiven(input.locale, input.planName);
    const company = input.companyName;
    return this.notice(
      input.locale,
      input.to,
      company
        ? t("{{1}} has {{2}} free until {{3}}", company, plan, day)
        : t("You have {{1}} free until {{2}}", plan, day),
      [
        company
          ? t("Good news: the 2keevo team gave {{1}} {{2}} for free until {{3}}.", company, plan, day)
          : t("Good news: the 2keevo team gave you {{1}} for free until {{2}}.", plan, day),
        t("There's nothing to pay and no card is needed. Every paid feature is on now."),
        company
          ? t("We'll remind you a week before it ends. To keep the company open after that, subscribe to Team.")
          : t("We'll remind you a week before it ends. After that the account moves to the Free plan, and nothing is deleted."),
      ],
      { label: t("See your plan"), path: "/settings/billing" }
    );
  }

  /** Free access from staff ends within a week. */
  async sendComplimentaryEnding(input: Lang & { to: string; planName: string; endsAt: Date; companyName?: string | null }) {
    const t = words(input.locale);
    const day = dateWords(input.locale).long(input.endsAt);
    const plan = trGiven(input.locale, input.planName);
    const what = input.companyName ? t("{{1}}'s free {{2}}", input.companyName, plan) : t("Your free {{1}}", plan);
    return this.notice(
      input.locale,
      input.to,
      t("{{1}} ends on {{2}}", what, day),
      [
        t("{{1}} on 2keevo ends on {{2}}.", what, day),
        input.companyName
          ? t("Subscribe to Team to keep the company open. If no one does, it's suspended: items are hidden but kept.")
          : t("Subscribe to keep it. If you don't, the account moves to the Free plan and every item stays where it is."),
        t("Subscribe now and the first payment waits until the free period ends."),
      ],
      { label: t("Keep {{1}}", plan), path: "/settings/billing" }
    );
  }

  /** Free access from staff ended (a person moves to Free; a company's suspension email comes from its own job). */
  async sendComplimentaryEnded(input: Lang & { to: string; planName: string }) {
    const t = words(input.locale);
    const plan = trGiven(input.locale, input.planName);
    return this.notice(
      input.locale,
      input.to,
      t("Your free {{1}} has ended", plan),
      [
        t("Your free {{1}} on 2keevo has ended, and the account is on the Free plan now.", plan),
        t("Nothing was deleted. Collections and shares over the Free limits keep working; you just can't add new ones."),
      ],
      { label: t("See plans"), path: "/settings/billing" }
    );
  }

  /** A short billing notice: paragraphs and one button. */
  private notice(
    locale: Locale | undefined,
    to: string,
    subject: string,
    paragraphs: string[],
    button: { label: string; path: string }
  ) {
    const origin = EnvVars.FrontendOrigin || "http://localhost:5173";
    const link = `${origin}${button.path}`;
    const text = [...paragraphs.flatMap((paragraph) => [paragraph, ""]), words(locale)("{{1}}: {{2}}", button.label, link)].join("\n");
    const html = `<div style="font-family:Segoe UI,sans-serif;color:#1f2937;line-height:1.5;">
${paragraphs.map((paragraph) => `<p style="margin:0 0 16px;">${escapeHtml(paragraph)}</p>`).join("\n")}
<p style="margin:0;"><a href="${escapeHtml(link)}" style="display:inline-block;background:#6d5efc;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;">${escapeHtml(button.label)}</a></p>
</div>`;
    return this.deliver(to, subject, text, html);
  }

  async sendFamilyInvite(input: Lang & { to: string; organizer: string }) {
    const t = words(input.locale);
    return this.notice(
      input.locale,
      input.to,
      t("{{1}} invited you to their 2keevo Family", input.organizer),
      [
        t(
          "{{1}} invited you to join their Family plan on 2keevo. You get Premium, your own private vault, and a collection shared with the family.",
          input.organizer
        ),
        t("Your vault stays private: the organizer can't see your items, only what you put in the family collection."),
        t("The invitation expires in 14 days. If you don't have a 2keevo account yet, sign up with this email address first."),
      ],
      { label: t("Open the invitation"), path: "/settings/billing" }
    );
  }

  /** Existing companies, when Team trials start for everyone. */
  async sendCompanyTrialStarted(input: Lang & { to: string; companyName: string; endsAt: Date }) {
    const t = words(input.locale);
    const day = dateWords(input.locale).long(input.endsAt);
    return this.notice(
      input.locale,
      input.to,
      t("{{1}} has a free Team trial until {{2}}", input.companyName, day),
      [
        t(
          "Companies on 2keevo are part of the Team plan now. {{1}} gets a free 14-day Team trial: nothing is charged and nothing changes for your members.",
          input.companyName
        ),
        t(
          "To keep the company open after {{1}}, subscribe to Team. Only members who accepted their invitation are billed, with a minimum of 2.",
          day
        ),
        t(
          "If the trial ends unpaid, the company is suspended: its items are hidden but kept, everyone's personal vaults are untouched, and you can still export the company's items."
        ),
      ],
      { label: t("Subscribe to Team"), path: "/settings/billing" }
    );
  }

  async sendPaymentFailed(input: Lang & { to: string; planName: string; companyName?: string | null; graceEndsAt: Date }) {
    const t = words(input.locale);
    const plan = trGiven(input.locale, input.planName);
    const what = input.companyName ? t("{{1}}'s {{2}} plan", input.companyName, plan) : t("your {{1}} plan", plan);
    const after = input.companyName
      ? t("the company is suspended (its items are hidden but kept)")
      : t("the account moves to the Free plan (nothing is deleted)");
    return this.notice(
      input.locale,
      input.to,
      t("Payment failed for {{1}}", what),
      [
        t("The latest payment for {{1}} on 2keevo didn't go through. Stripe will try again over the next days.", what),
        t(
          "Everything keeps working until {{1}}. If no payment goes through by then, {{2}}.",
          dateWords(input.locale).long(input.graceEndsAt),
          after
        ),
        t("Updating the card usually fixes it."),
      ],
      { label: t("Update payment method"), path: "/settings/billing" }
    );
  }

  async sendRenewalReminder(input: Lang & { to: string; planName: string; companyName?: string | null; renewsAt: Date }) {
    const t = words(input.locale);
    const plan = trGiven(input.locale, input.planName);
    const day = dateWords(input.locale).long(input.renewsAt);
    const what = input.companyName ? t("{{1}}'s yearly {{2}} plan", input.companyName, plan) : t("Your yearly {{1}} plan", plan);
    return this.notice(
      input.locale,
      input.to,
      t("{{1}} renews on {{2}}", what, day),
      [
        t("{{1}} on 2keevo renews on {{2}}, and the card on file will be charged for another year.", what, day),
        t("Nothing to do if you'd like to keep it. To change or cancel it, open Billing before that date."),
      ],
      { label: t("Manage billing"), path: "/settings/billing" }
    );
  }

  /**
   * A paid plan started from checkout. This is the confirmation on a durable medium the consumer
   * code asks for (L221-13): the buyer asked for the plan to start immediately and keeps the right
   * to withdraw, with a full refund within 14 days of the first payment.
   */
  async sendSubscriptionStarted(input: Lang & { to: string; planName: string; companyName?: string | null }) {
    const t = words(input.locale);
    const plan = trGiven(input.locale, input.planName);
    const site = (process.env.WEBSITE_URL || "https://2keevo.com").replace(/\/$/, "");
    const subject = input.companyName
      ? t("{{1}}'s {{2}} plan on 2keevo has started", input.companyName, plan)
      : t("Your {{1}} plan on 2keevo has started", plan);
    const what = input.companyName ? t("{{1}}'s {{2}} plan", input.companyName, plan) : t("your {{1}} plan", plan);
    return this.notice(
      input.locale,
      input.to,
      subject,
      [
        t("Thank you for subscribing. As you asked at checkout, {{1}} started immediately.", what),
        t(
          "You can still withdraw within 14 days of your first payment and get a full refund. To do so, reply to this email, for example with the withdrawal form in our Subscription policy: {{1}}",
          `${site}/subscription-policy#withdrawal-form`
        ),
      ],
      { label: t("Manage billing"), path: "/settings/billing" }
    );
  }

  async sendCompanySuspended(input: Lang & { to: string; companyName: string }) {
    const t = words(input.locale);
    return this.notice(
      input.locale,
      input.to,
      t("{{1}} is suspended on 2keevo", input.companyName),
      [
        t(
          "{{1}} no longer has a Team plan, so the company is suspended. Its items are hidden from members but kept, and everyone's personal vaults are untouched.",
          input.companyName
        ),
        t("As the owner you can still export the company's items. Subscribe to Team to reopen the company exactly as it was."),
      ],
      { label: t("Reopen the company"), path: "/settings/billing" }
    );
  }

  /** A suspended company nears 90 days unpaid. */
  async sendRemovalWarning(input: Lang & { to: string; companyName: string; removalOn: Date; final: boolean }) {
    const t = words(input.locale);
    const day = dateWords(input.locale).long(input.removalOn);
    return this.notice(
      input.locale,
      input.to,
      input.final
        ? t("Final warning: {{1}}'s items may be removed on {{2}}", input.companyName, day)
        : t("{{1}}'s items may be removed on {{2}}", input.companyName, day),
      [
        t(
          "{{1}} has been suspended on 2keevo without a Team plan. After {{2}}, the company and its items may be removed for good.",
          input.companyName,
          day
        ),
        t("Members' personal vaults are never removed. To keep the company's items, subscribe to Team or export them before that date."),
      ],
      { label: t("Keep the company"), path: "/settings/billing" }
    );
  }

  /* Emergency access ------------------------------------------------------------- */

  async sendEmergencyInvite(input: Lang & { to: string; from: string; waitDays: number }) {
    const t = words(input.locale);
    return this.notice(
      input.locale,
      input.to,
      t("{{1}} asked you to be their emergency contact on 2keevo", input.from),
      [
        t("{{1}} would like you to be able to reach their 2keevo vault if something happens to them.", input.from),
        t(
          "If you ever ask for access, {{1}} has {{2}} {{3}} to refuse. After that you can read their personal vault, but not change it.",
          input.from,
          String(input.waitDays),
          input.waitDays === 1 ? t("day") : t("days")
        ),
        t("If you don't have a 2keevo account yet, sign up with this email address first, then accept on the Emergency access page."),
      ],
      { label: t("Open the invitation"), path: "/emergency" }
    );
  }

  /** To the owner: a contact asked for access (and the reminders while it waits). */
  async sendEmergencyRequested(input: Lang & { to: string; from: string; grantsAt: Date; reminder: boolean }) {
    const t = words(input.locale);
    return this.notice(
      input.locale,
      input.to,
      input.reminder
        ? t("Reminder: {{1}} asked for emergency access to your vault", input.from)
        : t("{{1}} asked for emergency access to your vault", input.from),
      [
        t("{{1}}, your emergency contact, asked for access to your 2keevo vault.", input.from),
        t(
          "If you do nothing, they can read your personal vault from {{1}}. If you didn't expect this, refuse the request now.",
          dateWords(input.locale).long(input.grantsAt)
        ),
      ],
      { label: t("Review the request"), path: "/emergency" }
    );
  }

  async sendEmergencyGranted(input: Lang & { to: string; from: string }) {
    const t = words(input.locale);
    return this.notice(
      input.locale,
      input.to,
      t("You now have emergency access to {{1}}'s vault", input.from),
      [t("You can now read {{1}}'s personal 2keevo vault. Open it from the Emergency access page.", input.from)],
      { label: t("Open the vault"), path: "/emergency" }
    );
  }

  async sendEmergencyGrantedOwner(input: Lang & { to: string; contact: string }) {
    const t = words(input.locale);
    return this.notice(
      input.locale,
      input.to,
      t("{{1}} now has emergency access to your vault", input.contact),
      [
        t("The waiting time ended, so {{1}} can now read your personal 2keevo vault.", input.contact),
        t("If this is a mistake, end their access on the Emergency access page. It stops at once."),
      ],
      { label: t("Emergency access"), path: "/emergency" }
    );
  }

  async sendEmergencyRefused(input: Lang & { to: string; from: string; ended: boolean }) {
    const t = words(input.locale);
    return this.notice(
      input.locale,
      input.to,
      input.ended
        ? t("{{1}} ended your emergency access", input.from)
        : t("{{1}} refused your emergency access request", input.from),
      [
        input.ended
          ? t("{{1}} ended your access to their 2keevo vault. You're still their emergency contact and can ask again.", input.from)
          : t("{{1}} refused your request for access to their 2keevo vault. You're still their emergency contact.", input.from),
      ],
      { label: t("Emergency access"), path: "/emergency" }
    );
  }

  /** To 2keevo's admins: a company asked for the nonprofit or school discount. Staff read English: the admin app stays English. */
  async sendDiscountRequested(input: { to: string; companyName: string; organization: string; kind: string }) {
    return this.notice(
      undefined,
      input.to,
      `Discount request: ${input.companyName}`,
      [`${input.companyName} asked for the ${input.kind} discount, as ${input.organization}.`],
      { label: "Review it", path: "/admin" }
    );
  }

  /** To the company owner: what 2keevo decided about their discount request. */
  async sendDiscountDecision(input: Lang & { to: string; companyName: string; approved: boolean; percent: number }) {
    const t = words(input.locale);
    const percent = String(input.percent);
    return this.notice(
      input.locale,
      input.to,
      input.approved
        ? t("{{1}} now has {{2}}% off Team", input.companyName, percent)
        : t("About {{1}}'s discount request", input.companyName),
      input.approved
        ? [
            t("Your request was approved: {{1}} gets {{2}}% off Team for as long as it stays on Team.", input.companyName, percent),
            t("If the company already pays, the discount applies from the next invoice. Otherwise it's taken off when you subscribe."),
          ]
        : [
            t("We couldn't approve the nonprofit or school discount for {{1}}.", input.companyName),
            t("If you think we got it wrong, send the request again from Billing, with a link that shows the organization's status."),
          ],
      { label: t("Open Billing"), path: "/settings/billing" }
    );
  }
}

export default new EmailService();
