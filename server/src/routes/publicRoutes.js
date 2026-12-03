import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import Blog from "../models/Blog.js";
import Enquiry from "../models/Enquiry.js";
import Review from "../models/Review.js";
import { MongoRateLimitStore } from "../services/mongoRateLimitStore.js";
import { notifyAdmins } from "../services/notificationService.js";

const router = Router();
const enquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  store: new MongoRateLimitStore(),
  standardHeaders: "draft-8",
  legacyHeaders: false
});

router.get("/blogs", async (req, res, next) => {
  try {
    const blogs = await Blog.find({ isPublished: true }).sort({ createdAt: -1 }).select("-authorId");
    res.json({ blogs });
  } catch (error) {
    next(error);
  }
});

router.get("/reviews", async (req, res, next) => {
  try {
    const reviews = await Review.find()
      .sort({ createdAt: -1 })
      .limit(12)
      .populate("userId", "name")
      .populate("comments.userId", "name");
    res.json({ reviews });
  } catch (error) {
    next(error);
  }
});

const enquirySchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.email(),
  phone: z.string().trim().min(7).max(20),
  subject: z.string().trim().min(2).max(160),
  message: z.string().trim().min(10).max(3000)
});

router.post("/enquiries", enquiryLimiter, async (req, res, next) => {
  try {
    const parsed = enquirySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(422).json({ message: "Please check your enquiry details", issues: parsed.error.flatten() });
    }
    const enquiry = await Enquiry.create(parsed.data);
    await notifyAdmins({
      type: "enquiry-created",
      title: "New enquiry",
      message: `${enquiry.name} sent an enquiry about ${enquiry.subject}.`,
      link: "/admin/enquiries"
    });
    res.status(201).json({ message: "Thank you. Café Rasa will contact you soon." });
  } catch (error) {
    next(error);
  }
});

export default router;
