import jwt from "jsonwebtoken";
import { z } from "zod";
import { createCsrfToken } from "../middleware/security.js";
import {
  createTotpUri,
  decryptMfaSecret,
  encryptMfaSecret,
  generateMfaSecret,
  verifyTotpToken
} from "../services/mfaService.js";
import User from "../models/User.js";
import { authCookieName, signAccessToken, signRefreshToken } from "../middleware/auth.js";
import { createUser, sanitizeUser } from "../services/authService.js";

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(20),
  email: z.email(),
  password: z.string().min(8).max(72),
  confirmPassword: z.string()
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"]
});

const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1).max(72)
});

const mfaSchema = z.object({
  challengeToken: z.string().min(1),
  code: z.string().regex(/^\d{6}$/)
}).strict();

function cookieOptions(maxAge) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge
  };
}

export function csrf(req, res) {
  const token = createCsrfToken();
  res.cookie("cafe_rasa_csrf", token, {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/"
  });
  res.json({ csrfToken: token });
}

function signMfaChallenge(user, purpose) {
  return jwt.sign({ sub: user.id, purpose }, process.env.JWT_ACCESS_SECRET, { expiresIn: "10m" });
}

function verifyMfaChallenge(token, purpose) {
  try {
    const payload = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    return typeof payload === "object" && payload.purpose === purpose ? payload : null;
  } catch {
    return null;
  }
}

function issueSession(user, res) {
  res.cookie(authCookieName, signAccessToken(user), cookieOptions(15 * 60 * 1000));
  res.cookie("cafe_rasa_refresh", signRefreshToken(user), cookieOptions(7 * 24 * 60 * 60 * 1000));
  return { user: sanitizeUser(user) };
}

export async function register(req, res) {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(422).json({ message: "Invalid registration details", issues: parsed.error.flatten() });

  const user = await createUser(parsed.data);
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  res.cookie(authCookieName, accessToken, cookieOptions(15 * 60 * 1000));
  res.cookie("cafe_rasa_refresh", refreshToken, cookieOptions(7 * 24 * 60 * 60 * 1000));
  res.status(201).json({ user: sanitizeUser(user) });
}

export async function login(req, res) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(422).json({ message: "Invalid login details" });

  const user = await User.findOne({ email: parsed.data.email.toLowerCase() })
    .select("+passwordHash +refreshTokenVersion +mfaSecret +mfaCounter");
  if (!user || user.isActive === false || !(await user.comparePassword(parsed.data.password))) {
    return res.status(401).json({ message: "Invalid email or password" });
  }

  if (user.role === "admin") {
    if (!user.mfaEnabled) {
      const secret = generateMfaSecret();
      const pendingUser = await User.findOneAndUpdate(
        { _id: user._id, role: "admin", isActive: { $ne: false }, mfaEnabled: false },
        { $set: { mfaSecret: encryptMfaSecret(secret), mfaCounter: -1 } },
        { new: true }
      );
      if (!pendingUser) return res.status(409).json({ message: "Admin MFA status changed; sign in again" });
      return res.json({
        mfaSetupRequired: true,
        challengeToken: signMfaChallenge(pendingUser, "mfa-enrollment"),
        secret,
        totpUri: createTotpUri(user.email, secret)
      });
    }
    return res.json({
      mfaRequired: true,
      challengeToken: signMfaChallenge(user, "mfa-login")
    });
  }

  res.json(issueSession(user, res));
}

export async function setupAdminMfa(req, res) {
  const parsed = mfaSchema.safeParse(req.body);
  if (!parsed.success) return res.status(422).json({ message: "Enter a valid six-digit authenticator code" });
  const challenge = verifyMfaChallenge(parsed.data.challengeToken, "mfa-enrollment");
  if (!challenge) return res.status(401).json({ message: "MFA setup session expired" });

  const user = await User.findOne({
    _id: challenge.sub,
    role: "admin",
    isActive: { $ne: false },
    mfaEnabled: false
  }).select("+mfaSecret +mfaCounter");
  if (!user || !user.mfaSecret) return res.status(401).json({ message: "MFA setup is no longer available" });

  const secret = decryptMfaSecret(user.mfaSecret);
  const counter = verifyTotpToken(secret, parsed.data.code, Date.now(), user.mfaCounter);
  if (counter === null) return res.status(401).json({ message: "Authenticator code is invalid or expired" });

  const enrolledUser = await User.findOneAndUpdate(
    { _id: user._id, role: "admin", isActive: { $ne: false }, mfaEnabled: false, mfaCounter: { $lt: counter } },
    { $set: { mfaEnabled: true, mfaCounter: counter }, $inc: { refreshTokenVersion: 1 } },
    { new: true }
  ).select("+refreshTokenVersion");
  if (!enrolledUser) return res.status(409).json({ message: "MFA setup was already completed; sign in again" });

  res.json(issueSession(enrolledUser, res));
}

export async function verifyAdminMfa(req, res) {
  const parsed = mfaSchema.safeParse(req.body);
  if (!parsed.success) return res.status(422).json({ message: "Enter a valid six-digit authenticator code" });
  const challenge = verifyMfaChallenge(parsed.data.challengeToken, "mfa-login");
  if (!challenge) return res.status(401).json({ message: "MFA sign-in session expired" });

  const user = await User.findOne({
    _id: challenge.sub,
    role: "admin",
    isActive: { $ne: false },
    mfaEnabled: true
  }).select("+mfaSecret +mfaCounter");
  if (!user || !user.mfaSecret) return res.status(401).json({ message: "Invalid authenticator code" });

  const secret = decryptMfaSecret(user.mfaSecret);
  const counter = verifyTotpToken(secret, parsed.data.code, Date.now(), user.mfaCounter);
  if (counter === null) return res.status(401).json({ message: "Invalid or already-used authenticator code" });

  const verifiedUser = await User.findOneAndUpdate(
    { _id: user._id, role: "admin", isActive: { $ne: false }, mfaEnabled: true, mfaCounter: { $lt: counter } },
    { $set: { mfaCounter: counter } },
    { new: true }
  ).select("+refreshTokenVersion");
  if (!verifiedUser) return res.status(401).json({ message: "Invalid or already-used authenticator code" });

  res.json(issueSession(verifiedUser, res));
}

export async function me(req, res) {
  res.json({ user: sanitizeUser(req.user) });
}

export async function logout(req, res) {
  const token = req.cookies?.cafe_rasa_refresh;
  if (token) {
    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    } catch (error) {
      if (!(error instanceof jwt.JsonWebTokenError)) throw error;
    }
    if (payload && typeof payload === "object") {
      await User.updateOne(
        { _id: payload.sub, refreshTokenVersion: payload.tokenVersion },
        { $inc: { refreshTokenVersion: 1 } }
      );
    }
  }
  res.clearCookie(authCookieName);
  res.clearCookie("cafe_rasa_refresh");
  res.status(204).end();
}

export async function refresh(req, res) {
  const token = req.cookies?.cafe_rasa_refresh;
  if (!token) return res.status(401).json({ message: "Refresh session required" });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
  } catch {
    return res.status(401).json({ message: "Refresh session expired" });
  }

  const user = await User.findOneAndUpdate(
    {
      _id: payload.sub,
      refreshTokenVersion: payload.tokenVersion,
      isActive: { $ne: false },
      $or: [{ role: { $ne: "admin" } }, { role: "admin", mfaEnabled: true }]
    },
    { $inc: { refreshTokenVersion: 1 } },
    { new: true }
  ).select("+refreshTokenVersion");
  if (!user) {
    return res.status(401).json({ message: "Refresh session invalid" });
  }

  res.cookie(authCookieName, signAccessToken(user), cookieOptions(15 * 60 * 1000));
  res.cookie("cafe_rasa_refresh", signRefreshToken(user), cookieOptions(7 * 24 * 60 * 60 * 1000));
  res.json({ user: sanitizeUser(user) });
}
