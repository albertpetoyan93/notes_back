import { usernameFromEmail } from "@src/services/usernames";
import User from "../models/User";
import UserPasskey from "../models/UserPasskey";
import CompanyService from "./CompanyService";
import EmailService from "./EmailService";
import EmailVerificationService from "./EmailVerificationService";
import FamilyService from "./FamilyService";
import logger from "jet-logger";
import { Op } from "sequelize";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import EnvVars from "../common/EnvVars";
import { SessionKind } from "../models/UserSession";
import SessionService, { SessionMeta } from "./SessionService";
import E2EAccountService from "./E2EAccountService";
import { userByEmail } from "../util/userByEmail";
import { asLocale, localeForUser } from "../util/locale";

const RESET_MESSAGE =
  "If an account exists for that email, we sent a reset link.";

interface RegisterData {
  /** Optional: made from the email when left out. */
  username?: string;
  email: string;
  /** For end-to-end accounts, the sign-in key (as in e2e.password). */
  password: string;
  fullName?: string;
  /** End-to-end keys made in the browser (E2EAccountService.checkedBundle). */
  e2e?: Record<string, unknown>;
  /** The language the sign-up screen was in. */
  locale?: unknown;
}

interface LoginData {
  email: string;
  /** Accounts without end-to-end encryption. */
  password?: string;
  /** Accounts with it: the sign-in key the browser derived from the master password. */
  authKey?: string;
}

/** Thrown when an old app sends a typed password for a master-password account. */
export const E2E_REQUIRED = "E2E_REQUIRED";

class AuthService {
  /**
   * Register a new user
   */
  static async register(data: RegisterData) {
    // Stored trimmed and in lower case, and any letter case counts as taken:
    // "Bob@x.com" and "bob@x.com" are one inbox, so they must be one account.
    const email = String(data.email || "").trim().toLowerCase();
    const chosen = String(data.username || "").trim();
    const existingUser =
      (chosen ? await User.findOne({ where: { username: chosen } }) : null) || (await userByEmail(email));

    if (existingUser) {
      throw new Error("Username or email already exists");
    }

    // The short sign-up form doesn't ask for a username: make one from the email.
    const username =
      chosen ||
      (await usernameFromEmail(email, async (name) => Boolean(await User.findOne({ where: { username: name } }))));

    // Create new user (password will be hashed by the model hook)
    const user = await User.create({
      username,
      email,
      password: data.password,
      fullName: data.fullName,
      locale: asLocale(data.locale),
      ...(data.e2e ? { ...data.e2e, e2eEnabled: true, e2eSince: new Date() } : {}),
    });

    // Address-based invites wait until the address is confirmed (claimInvites checks it).
    await CompanyService.claimInvites(user.id, user.email);
    await FamilyService.claimInvites(user.id, user.email);
    await EmailVerificationService.issue(user);

    return user;
  }

  /**
   * Login user
   */
  static async login(data: LoginData) {
    // Same lookup as prelogin: any letter case, spaces ignored.
    const user = await userByEmail(data.email);

    if (!user) {
      throw new Error("Invalid credentials");
    }

    // Every account signs in with the key derived from the master password (stage 10.6).
    // A typed password can never match it, so an old app gets a clear message instead.
    if (!data.authKey) throw new Error(E2E_REQUIRED);
    if (!user.e2eEnabled) throw new Error("Invalid credentials");
    if (!/^[A-Za-z0-9_-]{43}$/.test(String(data.authKey))) throw new Error("Invalid credentials");
    if (!(await user.comparePassword(String(data.authKey)))) throw new Error("Invalid credentials");
    return user;
  }

  static issueSession(user: User, meta: SessionMeta = {}) {
    return SessionService.create(user.id, "web", meta);
  }

  /**
   * Exchange a valid refresh token for a new access token and a new refresh token.
   * The previous refresh token stops working.
   */
  static rotateSession(refreshToken?: string, meta: SessionMeta = {}) {
    return SessionService.rotate(refreshToken, "web", meta);
  }

  static async issueExtensionSession(user: User, meta: SessionMeta = {}) {
    const session = await SessionService.create(user.id, "extension", meta);
    return { accessToken: session.accessToken, refreshToken: session.refreshToken };
  }

  static async rotateExtensionSession(refreshToken?: string, meta: SessionMeta = {}) {
    const session = await SessionService.rotate(refreshToken, "extension", meta);
    return { accessToken: session.accessToken, refreshToken: session.refreshToken };
  }

  static revokeExtensionSession(refreshToken?: string) {
    return SessionService.revokeByToken(refreshToken, "extension");
  }

  /**
   * Password was right but 2FA is on: a short-lived token that only
   * /2fa/verify accepts, so the code step does not ask for the password again.
   */
  static createLoginChallenge(user: User, kind: SessionKind) {
    return jwt.sign({ userId: user.id, type: "2fa", kind }, EnvVars.Jwt.Secret, {
      expiresIn: "5m",
    });
  }

  static async readLoginChallenge(token: string | undefined, kind: SessionKind) {
    try {
      const decoded = jwt.verify(String(token || ""), EnvVars.Jwt.Secret);
      if (
        typeof decoded !== "string" &&
        decoded.type === "2fa" &&
        decoded.kind === kind &&
        decoded.userId
      ) {
        const user = await User.findByPk(decoded.userId);
        if (user && user.twoFactorEnabled) return user;
      }
    } catch {
      // Falls through to the error below.
    }
    throw Object.assign(new Error("Sign-in expired. Enter your password again."), { code: "challenge_expired" });
  }

  static async requestPasswordReset(email: string) {
    const normalized = String(email || "").trim().toLowerCase();
    if (!normalized) return RESET_MESSAGE;

    const user = await User.findOne({
      // Escaped: a % or _ typed in the email must not match someone else's address.
      where: { email: { [Op.iLike]: normalized.replace(/[\\%_]/g, "\\$&") } },
    });
    if (!user) return RESET_MESSAGE;

    const token = crypto.randomBytes(32).toString("hex");
    const passwordResetTokenHash = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");
    const passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);

    // A master password can't be reset by email: the server can't open the
    // vault. The email says to use the recovery key; without it, the link
    // resets the account (AccountResetService: personal items are lost).
    await user.update({ passwordResetTokenHash, passwordResetExpires });
    try {
      if (EmailService.isConfigured()) await EmailService.sendAccountResetLink({ to: user.email, token, locale: localeForUser(user) });
      else this.logLinkOutsideProduction(user, "Account reset", `/auth/reset-account?token=${token}`);
    } catch (error) {
      logger.err(error, true);
    }
    return RESET_MESSAGE;
  }

  /** Without mail, a local dev server prints the link. Production never logs it: anyone reading the logs could use it. */
  private static logLinkOutsideProduction(user: User, what: string, path: string) {
    if (EnvVars.NodeEnv === "production") {
      logger.warn(`${what} asked for user ${user.id}, but email isn't set up: no link sent.`);
      return;
    }
    const origin = EnvVars.FrontendOrigin || "http://localhost:5173";
    logger.info(`${what} link for ${user.email}: ${origin}${path}`);
  }

  static revokeSession(refreshToken?: string) {
    return SessionService.revokeByToken(refreshToken, "web");
  }
}

export default AuthService;
