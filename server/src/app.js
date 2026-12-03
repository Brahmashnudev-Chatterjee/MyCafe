import cookieParser from "cookie-parser";
import express from "express";
import { applySecurity, csrfProtection, sanitizeRequest } from "./middleware/security.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import authRoutes from "./routes/authRoutes.js";
import publicRoutes from "./routes/publicRoutes.js";
import menuRoutes from "./routes/menuRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import billRoutes from "./routes/billRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";

export function createApp() {
  const app = express();
  applySecurity(app);
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use(sanitizeRequest);
  app.use(csrfProtection);
  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    next();
  });

  app.get("/api/v1/health", (req, res) => res.json({ status: "ok" }));
  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/public", publicRoutes);
  app.use("/api/v1/menu", menuRoutes);
  app.use("/api/v1/orders", orderRoutes);
  app.use("/api/v1/bills", billRoutes);
  app.use("/api/v1/reviews", reviewRoutes);
  app.use("/api/v1/admin", adminRoutes);
  app.use("/api/v1/notifications", notificationRoutes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
