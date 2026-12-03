import mongoose from "mongoose";

const offerSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, trim: true, default: "" },
  tierType: { type: String, enum: ["tier1", "tier2", "tier3", "custom"], required: true },
  price: { type: Number, required: true, min: 0 },
  taxRate: { type: Number, required: true, min: 0, max: 100, default: 5 },
  wifiHours: { type: Number, required: true, min: 0, default: 1 },
  deviceMultiplier: { type: Number, enum: [1, 2, 3], required: true, default: 1 },
  rewardPoints: { type: Number, required: true, min: 0 },
  isActive: { type: Boolean, default: true },
  validUntil: { type: Date, default: null }
}, { timestamps: true });

export default mongoose.model("Offer", offerSchema);
