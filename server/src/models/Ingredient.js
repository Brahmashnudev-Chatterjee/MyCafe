import mongoose from "mongoose";

const ingredientSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, unique: true },
  unit: { type: String, enum: ["g", "ml", "pcs"], required: true },
  stockQty: { type: Number, required: true, min: 0, default: 0 },
  reorderThreshold: { type: Number, required: true, min: 0, default: 0 },
  costPerUnit: { type: Number, required: true, min: 0, default: 0 }
}, { timestamps: true });

export default mongoose.model("Ingredient", ingredientSchema);
