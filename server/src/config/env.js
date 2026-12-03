import "dotenv/config";

export function validateEnvironment() {
  const required = ["MONGODB_URI", "JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET", "MFA_ENCRYPTION_KEY"];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  for (const key of ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET"]) {
    const secret = process.env[key];
    if (Buffer.byteLength(secret, "utf8") < 32 || secret.toLowerCase().includes("replace-with")) {
      throw new Error(`${key} must be a non-placeholder secret of at least 32 bytes`);
    }
  }
  if (process.env.JWT_ACCESS_SECRET === process.env.JWT_REFRESH_SECRET) {
    throw new Error("JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different");
  }
  if (!/^[a-f0-9]{64}$/i.test(process.env.MFA_ENCRYPTION_KEY)) {
    throw new Error("MFA_ENCRYPTION_KEY must be 32 random bytes encoded as 64 hexadecimal characters");
  }
  if ([process.env.JWT_ACCESS_SECRET, process.env.JWT_REFRESH_SECRET]
    .some((secret) => secret.toLowerCase() === process.env.MFA_ENCRYPTION_KEY.toLowerCase())) {
    throw new Error("MFA_ENCRYPTION_KEY must be different from both JWT secrets");
  }
  if (process.env.NODE_ENV === "production") {
    let clientUrl;
    try {
      clientUrl = new URL(process.env.CLIENT_URL);
    } catch {
      throw new Error("CLIENT_URL must be an absolute HTTPS URL in production");
    }
    if (clientUrl.protocol !== "https:") {
      throw new Error("CLIENT_URL must be an absolute HTTPS URL in production");
    }
    if (/localhost|127\.0\.0\.1|\[?::1\]?/i.test(process.env.MONGODB_URI)) {
      throw new Error("MONGODB_URI must not point to localhost in production");
    }
  }
}
