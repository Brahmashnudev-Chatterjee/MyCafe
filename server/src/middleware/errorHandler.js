import pino from "pino";

const logger = pino({
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.body.password",
      "req.body.confirmPassword",
      "req.body.token",
      "req.cookies.cafe_rasa_access",
      "req.cookies.cafe_rasa_refresh"
    ],
    censor: "[REDACTED]"
  }
});

export function notFound(req, res) {
  res.status(404).json({ message: "Route not found" });
}

export function errorHandler(err, req, res, next) {
  logger.error({ err, path: req.originalUrl }, "Unhandled request error");
  if (err?.code === 11000) {
    if (err.keyPattern?.slug) {
      return res.status(409).json({ message: "A category with this name already exists" });
    }
    if (err.keyPattern?.phone) {
      return res.status(409).json({ message: "An account with this phone number already exists" });
    }
    if (err.keyPattern?.orderNumber || err.keyPattern?.orderCode) {
      return res.status(409).json({ message: "An order number collision occurred. Please place the order again." });
    }
    if (err.keyPattern?.idempotencyKey) {
      return res.status(409).json({ message: "This checkout has already been received. Refresh your orders before trying again." });
    }
    return res.status(409).json({ message: "An account with these details already exists" });
  }
  res.status(err.status || 500).json({
    message: err.status ? err.message : "Internal server error"
  });
}
