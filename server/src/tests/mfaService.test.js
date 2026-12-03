import { afterEach, describe, expect, it } from "vitest";
import {
  decryptMfaSecret,
  encodeBase32,
  encryptMfaSecret,
  generateMfaSecret,
  generateTotpCode,
  verifyTotpToken
} from "../services/mfaService.js";

const originalKey = process.env.MFA_ENCRYPTION_KEY;

afterEach(() => {
  if (originalKey === undefined) delete process.env.MFA_ENCRYPTION_KEY;
  else process.env.MFA_ENCRYPTION_KEY = originalKey;
});

describe("admin MFA service", () => {
  it("verifies RFC 4226 HOTP output through the TOTP counter", () => {
    const secret = encodeBase32(Buffer.from("12345678901234567890"));
    expect(generateTotpCode(secret, 1)).toBe("287082");
    expect(verifyTotpToken(secret, "287082", 59_000)).toBe(1);
    expect(verifyTotpToken(secret, "287082", 59_000, 1)).toBeNull();
    expect(verifyTotpToken(secret, "12x082", 59_000)).toBeNull();
  });

  it("encrypts MFA secrets at rest and generates high-entropy secrets", () => {
    process.env.MFA_ENCRYPTION_KEY = "a".repeat(64);
    const secret = generateMfaSecret();
    const encrypted = encryptMfaSecret(secret);
    expect(encrypted).not.toContain(secret);
    expect(decryptMfaSecret(encrypted)).toBe(secret);
    expect(generateMfaSecret()).not.toBe(secret);
  });
});
