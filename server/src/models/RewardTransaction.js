import mongoose from "mongoose";

const rewardTransactionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  type: { type: String, enum: ["Earn", "Redeem", "StreakBonus"], required: true },
  points: { type: Number, required: true, min: 1 },
  referenceBillId: { type: mongoose.Schema.Types.ObjectId, ref: "Bill", required: true },
  description: { type: String, required: true, maxlength: 300 }
}, { timestamps: true });

rewardTransactionSchema.index({ referenceBillId: 1, type: 1 }, { unique: true });

export default mongoose.model("RewardTransaction", rewardTransactionSchema);
