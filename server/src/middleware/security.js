import cors from "cors";
import { randomBytes, timingSafeEqual } from "node:crypto";
import helmet from "helmet";

function stripMongoOperators(value) {
  if (Array.isArray(value)) return value.map(stripMongoOperators);
  if (!value || typeof value !== "object") return value;

  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !key.includes("$") && !key.includes("."))
      .map(([key, nested]) => [key, stripMongoOperators(nested)])
  );
}

export function sanitizeRequest(req, res, next) {
  if (req.body) req.body = stripMongoOperators(req.body);
  req.sanitizedQuery = stripMongoOperators(req.query || {});
  next();
}

export function createCsrfToken() {
  return randomBytes(32).toString("hex");
}

export function csrfProtection(req, res, next) {
  if (process.env.NODE_ENV === "test" || ["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();

  const cookieToken = req.cookies?.cafe_rasa_csrf;
  const headerToken = req.get("X-CSRF-Token");
  if (typeof cookieToken !== "string" || typeof headerToken !== "string") {
    return res.status(403).json({ message: "CSRF token required" });
  }
  const cookieBuffer = Buffer.from(cookieToken);
  const headerBuffer = Buffer.from(headerToken);
  if (cookieBuffer.length !== headerBuffer.length || !timingSafeEqual(cookieBuffer, headerBuffer)) {
    return res.status(403).json({ message: "CSRF token invalid" });
  }
  next();
}

export function applySecurity(app) {
  const clientOrigin = process.env.CLIENT_URL || "http://localhost:5173";
  const socketOrigin = clientOrigin.replace(/^http/, "ws");
  app.disable("x-powered-by");
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        connectSrc: ["'self'", clientOrigin, socketOrigin]
      }
    }
  }));
  app.use(cors({
    origin: clientOrigin,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE"]
  }));
}
