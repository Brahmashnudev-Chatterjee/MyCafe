import mongoose from "mongoose";

const expenseSchema = new mongoose.Schema({
  category: { type: String, enum: ["Payroll", "InventoryRestock", "Utilities", "Rent"], required: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  staffMemberName: { type: String, trim: true, maxlength: 100, default: null },
  basePay: { type: Number, min: 0, default: 0 },
  bonus: { type: Number, min: 0, default: 0 },
  deductions: { type: Number, min: 0, default: 0 },
  amount: { type: Number, required: true, min: 0 },
  expenseDate: { type: Date, required: true, index: true }
}, { timestamps: true });

expenseSchema.index({ category: 1, expenseDate: 1 });

export default mongoose.model("Expense", expenseSchema);
