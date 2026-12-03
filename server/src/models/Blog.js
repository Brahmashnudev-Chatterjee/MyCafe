import mongoose from "mongoose";

const blogSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    summary: { type: String, required: true, trim: true, maxlength: 500 },
    content: { type: String, required: true },
    coverImageUrl: { type: String, default: null },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    isPublished: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export default mongoose.model("Blog", blogSchema);
