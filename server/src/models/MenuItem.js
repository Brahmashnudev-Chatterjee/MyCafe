import mongoose from "mongoose";

const recipeSchema = new mongoose.Schema({
  ingredientId: { type: mongoose.Schema.Types.ObjectId, ref: "Ingredient", required: true },
  qtyRequired: { type: Number, required: true, min: 0 }
}, { _id: false });

const menuItemSchema = new mongoose.Schema({
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 1000, default: "" },
  price: { type: Number, required: true, min: 0 },
  taxRate: { type: Number, required: true, min: 0, max: 100, default: 5 },
  imageUrl: { type: String, default: null },
  isActive: { type: Boolean, default: true },
  deletedAt: { type: Date, default: null, select: false },
  rewardPoints: { type: Number, min: 0, default: 0 },
  recipe: { type: [recipeSchema], default: [] }
}, { timestamps: true });

export default mongoose.model("MenuItem", menuItemSchema);
