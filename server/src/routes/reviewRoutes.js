import { Router } from "express";
import { z } from "zod";
import Review from "../models/Review.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const reviews = await Review.find().sort({ createdAt: -1 }).limit(50).populate("userId", "name").populate("comments.userId", "name");
    res.json({ reviews });
  } catch (error) {
    next(error);
  }
});

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).default(""),
  content: z.string().trim().min(3).max(2000)
});

router.post("/", requireAuth, async (req, res, next) => {
  try {
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid review", issues: parsed.error.flatten() });
    const review = await Review.create({ ...parsed.data, userId: req.user.id });
    res.status(201).json({ review });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id", requireAuth, async (req, res, next) => {
  try {
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid review", issues: parsed.error.flatten() });
    const review = await Review.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { $set: parsed.data },
      { new: true, runValidators: true }
    );
    if (!review) return res.status(404).json({ message: "Review not found" });
    res.json({ review });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/like", requireAuth, async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.id);
    if (!review) return res.status(404).json({ message: "Review not found" });
    const alreadyLiked = review.likes.some((id) => id.equals(req.user._id));
    const operation = alreadyLiked ? { $pull: { likes: req.user._id } } : { $addToSet: { likes: req.user._id } };
    const updated = await Review.findByIdAndUpdate(review.id, operation, { new: true });
    res.json({ review: updated, liked: !alreadyLiked });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/comments", requireAuth, async (req, res, next) => {
  try {
    const parsed = z.object({ text: z.string().trim().min(1).max(500) }).safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid comment", issues: parsed.error.flatten() });
    const review = await Review.findByIdAndUpdate(
      req.params.id,
      { $push: { comments: { userId: req.user._id, text: parsed.data.text } } },
      { new: true, runValidators: true }
    ).populate("comments.userId", "name");
    if (!review) return res.status(404).json({ message: "Review not found" });
    res.status(201).json({ review });
  } catch (error) {
    next(error);
  }
});

export default router;
