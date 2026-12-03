import bcrypt from "bcryptjs";
import User, { normalizePhone } from "../models/User.js";

export async function createUser({ name, email, phone, password }) {
  let normalizedPhone;
  try {
    normalizedPhone = normalizePhone(phone);
  } catch (cause) {
    const error = new Error(cause.message);
    error.status = 422;
    throw error;
  }

  const existing = await User.findOne({
    $or: [{ email: email.toLowerCase() }, { phone: normalizedPhone }]
  });
  if (existing) {
    const error = new Error(existing.email === email.toLowerCase()
      ? "An account with this email already exists"
      : "An account with this phone number already exists");
    error.status = 409;
    throw error;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  return User.create({ name, email, phone: normalizedPhone, passwordHash });
}

export function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    rewardPoints: user.rewardPoints,
    currentStreak: user.currentStreak,
    lastStreakBusinessDay: user.lastStreakBusinessDay,
    streakVoucherUnlocked: user.streakVoucherUnlocked,
    streakVoucherExpiresAt: user.streakVoucherExpiresAt,
    visitCount: user.visitCount,
    totalSpent: user.totalSpent
  };
}
