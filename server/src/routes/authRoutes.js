import { Router } from "express";
import rateLimit from "express-rate-limit";
import { csrf, login, logout, me, refresh, register, setupAdminMfa, verifyAdminMfa } from "../controllers/authController.js";
import { requireAuth } from "../middleware/auth.js";
import { MongoRateLimitStore } from "../services/mongoRateLimitStore.js";

const router = Router();
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  store: new MongoRateLimitStore(),
  standardHeaders: "draft-8",
  legacyHeaders: false
});

router.get("/csrf", csrf);
router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.post("/mfa/setup", authLimiter, setupAdminMfa);
router.post("/mfa/verify", authLimiter, verifyAdminMfa);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.get("/me", requireAuth, me);

export default router;
