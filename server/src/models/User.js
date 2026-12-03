import bcrypt from "bcryptjs";
import mongoose from "mongoose";

// Store one canonical representation so spaces, punctuation and an Indian
// country code cannot be used to create duplicate customer accounts.
export function normalizePhone(value) {
  const raw = String(value ?? "").trim();
  if (!raw || !/^[+()\s.\-\d]+$/.test(raw)) {
    throw new Error("Enter a valid phone number");
  }

  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);

  // Café Rasa's existing customers enter local Indian ten-digit numbers.
  // Persisting those as E.164 lets 98765 43210 and +91 98765-43210 match.
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length < 7 || digits.length > 15) {
    throw new Error("Enter a valid phone number");
  }
  return `+${digits}`;
}

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    phone: { type: String, required: true, unique: true, trim: true, maxlength: 16, set: normalizePhone },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    isActive: { type: Boolean, default: true },
    mfaEnabled: { type: Boolean, default: false },
    mfaSecret: { type: String, select: false },
    mfaCounter: { type: Number, default: -1, select: false },
    rewardPoints: { type: Number, default: 0, min: 0 },
    currentStreak: { type: Number, default: 0, min: 0, max: 7 },
    lastStreakBusinessDay: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    streakVoucherUnlocked: { type: Boolean, default: false },
    streakVoucherExpiresAt: { type: Date, default: null },
    visitCount: { type: Number, default: 0, min: 0 },
    totalSpent: { type: Number, default: 0, min: 0 },
    refreshTokenVersion: { type: Number, default: 0, select: false }
  },
  { timestamps: true }
);

userSchema.methods.comparePassword = function comparePassword(password) {
  return bcrypt.compare(password, this.passwordHash);
};

export default mongoose.model("User", userSchema);
