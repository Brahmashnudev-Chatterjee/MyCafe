import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { z } from "zod";
import { connectDatabase } from "../config/db.js";
import { validateEnvironment } from "../config/env.js";
import User, { normalizePhone } from "../models/User.js";
import {
  createTotpUri,
  encryptMfaSecret,
  generateMfaSecret,
  verifyTotpToken
} from "../services/mfaService.js";

const adminSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.email(),
  phone: z.string().trim().min(7).max(20),
  password: z.string().min(14).max(72)
});

async function promptSecret(label) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error("Bootstrap must run in an interactive terminal so the password can be hidden");
  }
  stdout.write(label);
  stdin.setRawMode(true);
  stdin.resume();
  return new Promise((resolve, reject) => {
    let value = "";
    const finish = (error) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener("data", onData);
      stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk) => {
      for (const character of chunk.toString()) {
        if (character === "\u0003") return finish(new Error("Bootstrap cancelled"));
        if (character === "\r" || character === "\n") return finish();
        if (character === "\u007f" || character === "\b") value = value.slice(0, -1);
        else value += character;
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  validateEnvironment();
  await connectDatabase();

  // Older project versions stored admins with a different document shape
  // (for example, `fullName`/`tokenVersion` and no password hash).  Those
  // records cannot authenticate through the current application, so they
  // must not block creation of the first usable admin account.
  const usableAdminFilter = {
    role: "admin",
    isActive: { $ne: false },
    name: { $type: "string" },
    email: { $type: "string" },
    phone: { $type: "string" },
    passwordHash: { $type: "string" }
  };
  if (await User.exists(usableAdminFilter)) {
    throw new Error("An active admin already exists; bootstrap is restricted to the first admin");
  }

  const prompt = createInterface({ input: stdin, output: stdout });
  const name = await prompt.question("Admin name: ");
  const email = await prompt.question("Admin email: ");
  const phone = await prompt.question("Admin phone: ");
  prompt.close();

  const password = await promptSecret("Admin password (hidden, minimum 14 characters): ");
  const confirmation = await promptSecret("Confirm password (hidden): ");
  if (password !== confirmation) throw new Error("Passwords do not match");

  const parsed = adminSchema.safeParse({ name, email, phone, password });
  if (!parsed.success) throw new Error("Admin details are invalid; use a valid email, phone and 14+ character password");
  let normalizedPhone;
  try {
    normalizedPhone = normalizePhone(parsed.data.phone);
  } catch {
    throw new Error("Admin details are invalid; use a valid email, phone and 14+ character password");
  }
  if (await User.exists({ $or: [{ email: parsed.data.email.toLowerCase() }, { phone: normalizedPhone }] })) {
    throw new Error("An account already uses this email or phone number");
  }

  const secret = generateMfaSecret();
  stdout.write("\nSet up an authenticator app with this manual-entry secret:\n");
  stdout.write(`${secret}\n`);
  stdout.write(`${createTotpUri(parsed.data.email, secret)}\n`);
  const codePrompt = createInterface({ input: stdin, output: stdout });
  const code = await codePrompt.question("Enter the current six-digit authenticator code: ");
  codePrompt.close();
  const mfaCounter = verifyTotpToken(secret, code, Date.now());
  if (mfaCounter === null) throw new Error("Authenticator code is invalid; rerun bootstrap and try again");

  const passwordHash = await bcrypt.hash(password, 12);
  await User.create({
    name: parsed.data.name,
    email: parsed.data.email,
    phone: normalizedPhone,
    passwordHash,
    role: "admin",
    mfaEnabled: true,
    mfaSecret: encryptMfaSecret(secret),
    mfaCounter
  });

  stdout.write("\nFirst admin created with MFA enabled.\n");
  stdout.write("Keep the authenticator configured; its secret will not be shown again.\n");
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
