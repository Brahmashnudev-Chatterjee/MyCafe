import jwt from "jsonwebtoken";
import User from "../models/User.js";

const accessCookie = "cafe_rasa_access";

export function signAccessToken(user) {
  return jwt.sign({
    sub: user.id,
    role: user.role,
    tokenVersion: user.refreshTokenVersion || 0
  }, process.env.JWT_ACCESS_SECRET, {
    expiresIn: process.env.ACCESS_TOKEN_TTL || "15m"
  });
}

export function signRefreshToken(user) {
  return jwt.sign(
    { sub: user.id, tokenVersion: user.refreshTokenVersion || 0 },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.REFRESH_TOKEN_TTL || "7d" }
  );
}

export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.[accessCookie];
    if (!token) return res.status(401).json({ message: "Authentication required" });

    const payload = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    const user = await User.findById(payload.sub).select("+refreshTokenVersion");
    if (
      !user
      || user.isActive === false
      || payload.tokenVersion !== (user.refreshTokenVersion || 0)
      || (user.role === "admin" && !user.mfaEnabled)
    ) {
      return res.status(401).json({ message: "Authentication required" });
    }

    req.user = user;
    next();
  } catch {
    res.status(401).json({ message: "Invalid or expired session" });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Insufficient permissions" });
    }
    next();
  };
}

export const authCookieName = accessCookie;
