import mongoose from "mongoose";

const billSchema = new mongoose.Schema({
  invoiceNumber: { type: String, required: true, unique: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  orderIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true }],
  subtotal: { type: Number, required: true, min: 0 },
  taxTotal: { type: Number, required: true, min: 0 },
  pointsRedeemed: { type: Number, min: 0, default: 0 },
  discountApplied: { type: Number, min: 0, default: 0 },
  finalPayable: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ["Generated", "Paid"], default: "Generated", index: true },
  paymentMethod: { type: String, enum: ["DemoOnline", "Cash"], default: null },
  paidAt: { type: Date, default: null },
  generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

export default mongoose.model("Bill", billSchema);
