import mongoose from "mongoose";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { connectDatabase } from "../config/db.js";
import { validateEnvironment } from "../config/env.js";
import User from "../models/User.js";

async function main() {
  validateEnvironment();
  await connectDatabase();

  const prompt = createInterface({ input: stdin, output: stdout });
  const email = (await prompt.question("Admin email to reset: ")).trim().toLowerCase();
  const confirmation = await prompt.question("Type RESET MFA to revoke sessions and require re-enrollment: ");
  prompt.close();
  if (confirmation !== "RESET MFA") throw new Error("MFA reset cancelled");

  const result = await User.updateOne(
    { email, role: "admin", isActive: { $ne: false } },
    {
      $set: { mfaEnabled: false, mfaSecret: null, mfaCounter: -1 },
      $inc: { refreshTokenVersion: 1 }
    }
  );
  if (!result.matchedCount) throw new Error("No active admin matched that email");
  stdout.write("MFA reset; the admin must sign in with their password and enroll a new authenticator.\n");
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
