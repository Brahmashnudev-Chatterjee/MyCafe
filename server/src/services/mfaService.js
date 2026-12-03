import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const MFA_PERIOD_MS = 30_000;

function encryptionKey() {
  const value = process.env.MFA_ENCRYPTION_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(value)) {
    throw new Error("MFA_ENCRYPTION_KEY must be 32 bytes encoded as 64 hex characters");
  }
  const key = Buffer.from(value, "hex");
  return key;
}

function decodeBase32(value) {
  let buffer = 0;
  let bits = 0;
  const bytes = [];
  for (const character of value.toUpperCase().replace(/=+$/, "")) {
    const digit = BASE32_ALPHABET.indexOf(character);
    if (digit < 0) throw new Error("Invalid base32 MFA secret");
    buffer = (buffer << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
      buffer &= (1 << bits) - 1;
    }
  }
  return Buffer.from(bytes);
}

export function encodeBase32(value) {
  let buffer = 0;
  let bits = 0;
  let output = "";
  for (const byte of value) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      output += BASE32_ALPHABET[(buffer >> bits) & 31];
      buffer &= (1 << bits) - 1;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(buffer << (5 - bits)) & 31];
  return output;
}

export function generateMfaSecret() {
  return encodeBase32(randomBytes(20));
}

export function createTotpUri(email, secret) {
  const label = encodeURIComponent(`Café Rasa:${email}`);
  const issuer = encodeURIComponent("Café Rasa");
  return `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

export function generateTotpCode(secret, counter) {
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", decodeBase32(secret)).update(counterBuffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = ((digest[offset] & 0x7f) << 24)
    | ((digest[offset + 1] & 0xff) << 16)
    | ((digest[offset + 2] & 0xff) << 8)
    | (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

export function verifyTotpToken(secret, token, now = Date.now(), lastCounter = -1) {
  if (typeof token !== "string" || !/^\d{6}$/.test(token)) return null;
  const currentCounter = Math.floor(now / MFA_PERIOD_MS);
  const candidate = Buffer.from(token);
  for (let counter = currentCounter - 1; counter <= currentCounter + 1; counter += 1) {
    if (counter < 0 || counter <= lastCounter) continue;
    const expected = Buffer.from(generateTotpCode(secret, counter));
    if (timingSafeEqual(candidate, expected)) return counter;
  }
  return null;
}

export function encryptMfaSecret(secret) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("hex")).join(".");
}

export function decryptMfaSecret(encrypted) {
  const [ivHex, tagHex, ciphertextHex, ...extra] = String(encrypted).split(".");
  if (extra.length || !ivHex || !tagHex || !ciphertextHex) throw new Error("Stored MFA secret is invalid");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextHex, "hex")),
    decipher.final()
  ]).toString("utf8");
}
