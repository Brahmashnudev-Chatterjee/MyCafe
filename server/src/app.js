import cookieParser from "cookie-parser";
import express from "express";
import { extname } from "node:path";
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

export function createApp({ clientDist } = {}) {
  const app = express();
  if (process.env.RENDER === "true") app.set("trust proxy", 1);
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

  if (clientDist) {
    app.use("/api", notFound);
    app.use(express.static(clientDist, { index: false, redirect: false }));
    app.use("/assets", notFound);
    app.get("/{*page}", (req, res, next) => {
      if (extname(req.path) || !req.accepts("html")) return next();
      res.sendFile("index.html", { root: clientDist });
    });
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
