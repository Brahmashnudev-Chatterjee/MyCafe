import mongoose from "mongoose";

const orderItemSchema = new mongoose.Schema({
  itemType: { type: String, enum: ["menu", "offer"], required: true },
  refId: { type: mongoose.Schema.Types.ObjectId, required: true },
  name: { type: String, required: true },
  qty: { type: Number, required: true, min: 1 },
  unitPrice: { type: Number, required: true, min: 0 },
  pointsEarned: { type: Number, required: true, min: 0, default: 0 }
}, { _id: false });

const orderSchema = new mongoose.Schema({
  orderCode: { type: String, required: true, unique: true, index: true },
  // Compatibility with the pre-migration unique orderNumber index retained
  // in existing MongoDB deployments. New checkouts store the same durable
  // identifier in both fields, while historical records remain readable.
  orderNumber: { type: String, unique: true, sparse: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  tableId: { type: String, required: true, trim: true },
  items: { type: [orderItemSchema], required: true },
  subtotal: { type: Number, required: true, min: 0 },
  taxAmount: { type: Number, required: true, min: 0 },
  discountAmount: { type: Number, required: true, min: 0, default: 0 },
  totalAmount: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ["Process", "Prepared", "Served"], default: "Process", index: true },
  billId: { type: mongoose.Schema.Types.ObjectId, ref: "Bill", default: null },
  paymentStatus: { type: String, enum: ["Pending", "Paid"], default: "Pending" },
  streakVoucherRequested: { type: Boolean, default: false },
  idempotencyKey: { type: String, required: true, unique: true, index: true }
}, { timestamps: true });

export default mongoose.model("Order", orderSchema);
