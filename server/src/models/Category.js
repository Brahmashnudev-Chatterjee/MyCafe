import mongoose from "mongoose";

const categorySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  // Retained for compatibility with the existing unique slug index in live
  // databases.  Routes derive it from the category name; it is not a value
  // an administrator needs to manage manually.
  slug: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
  bannerUrl: { type: String, default: null },
  description: { type: String, trim: true, maxlength: 500, default: "" },
  isActive: { type: Boolean, default: true },
  displayOrder: { type: Number, default: 0 }
}, { timestamps: true });

export default mongoose.model("Category", categorySchema);
