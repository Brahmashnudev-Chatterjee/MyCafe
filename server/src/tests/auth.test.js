import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import User from "../models/User.js";
import { decryptMfaSecret, generateTotpCode } from "../services/mfaService.js";
import { signAccessToken, signRefreshToken } from "../middleware/auth.js";

let mongo;
const app = createApp();

beforeAll(async () => {
  process.env.JWT_ACCESS_SECRET = "test-access-secret-at-least-32-characters";
  process.env.JWT_REFRESH_SECRET = "test-refresh-secret-at-least-32-characters";
  process.env.MFA_ENCRYPTION_KEY = "a".repeat(64);
  process.env.CLIENT_URL = "http://localhost:5173";
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

beforeEach(async () => {
  await User.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

describe("Phase 1 authentication", () => {
  it("registers a user and returns a secure HttpOnly session", async () => {
    const response = await request(app).post("/api/v1/auth/register").send({
      name: "Rasa Guest",
      phone: "9876543210",
      email: "guest@cafe.test",
      password: "StrongPass123",
      confirmPassword: "StrongPass123"
    });

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe("user");
    expect(response.body.user.passwordHash).toBeUndefined();
    expect(response.headers["set-cookie"].join(";")).toContain("HttpOnly");
  });

  it("logs in and serves the current user", async () => {
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/register").send({
      name: "Rasa Guest",
      phone: "9876543210",
      email: "guest@cafe.test",
      password: "StrongPass123",
      confirmPassword: "StrongPass123"
    });

    const me = await agent.get("/api/v1/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe("guest@cafe.test");

    await agent.post("/api/v1/auth/logout");
    const afterLogout = await agent.get("/api/v1/auth/me");
    expect(afterLogout.status).toBe(401);
  });

  it("rotates refresh cookies and rejects replayed refresh tokens", async () => {
    const agent = request.agent(app);
    const registration = await agent.post("/api/v1/auth/register").send({
      name: "Rasa Guest",
      phone: "9876543210",
      email: "refresh@cafe.test",
      password: "StrongPass123",
      confirmPassword: "StrongPass123"
    });
    const originalRefresh = registration.headers["set-cookie"]
      .find((cookie) => cookie.startsWith("cafe_rasa_refresh="))
      .split(";")[0];

    const refreshed = await agent.post("/api/v1/auth/refresh");
    const nextRefresh = refreshed.headers["set-cookie"]
      .find((cookie) => cookie.startsWith("cafe_rasa_refresh="))
      .split(";")[0];
    expect(refreshed.status).toBe(200);
    expect(nextRefresh).not.toBe(originalRefresh);
    expect((await request(app).post("/api/v1/auth/refresh").set("Cookie", originalRefresh)).status).toBe(401);

    expect((await agent.post("/api/v1/auth/logout")).status).toBe(204);
    expect((await agent.post("/api/v1/auth/refresh")).status).toBe(401);
  });

  it("requires admin TOTP enrollment and rejects a replayed login code", async () => {
    const admin = await User.create({
      name: "Rasa Admin",
      email: "mfa-admin@cafe.test",
      phone: "9876543210",
      passwordHash: await bcrypt.hash("StrongPass123", 12),
      role: "admin"
    });
    const accessCookie = `cafe_rasa_access=${signAccessToken(admin)}`;
    const refreshCookie = `cafe_rasa_refresh=${signRefreshToken(admin)}`;
    expect((await request(app).get("/api/v1/auth/me").set("Cookie", accessCookie)).status).toBe(401);
    expect((await request(app).post("/api/v1/auth/refresh").set("Cookie", refreshCookie)).status).toBe(401);

    const credentials = { email: "mfa-admin@cafe.test", password: "StrongPass123" };
    const enrollment = await request(app).post("/api/v1/auth/login").send(credentials);
    expect(enrollment.status).toBe(200);
    expect(enrollment.body.mfaSetupRequired).toBe(true);
    expect(enrollment.body.totpUri).toMatch(/^otpauth:\/\/totp\//);

    const setup = await request(app).post("/api/v1/auth/mfa/setup").send({
      challengeToken: enrollment.body.challengeToken,
      code: generateTotpCode(enrollment.body.secret, Math.floor(Date.now() / 30_000))
    });
    expect(setup.status).toBe(200);
    expect(setup.body.user.role).toBe("admin");
    expect(setup.body.user.mfaSecret).toBeUndefined();
    const storedAdmin = await User.findOne({ email: credentials.email }).select("+mfaSecret");
    expect(decryptMfaSecret(storedAdmin.mfaSecret)).toBe(enrollment.body.secret);

    const secondLogin = await request(app).post("/api/v1/auth/login").send(credentials);
    expect(secondLogin.body.mfaRequired).toBe(true);
    const code = generateTotpCode(enrollment.body.secret, Math.floor(Date.now() / 30_000) + 1);
    const verified = await request(app).post("/api/v1/auth/mfa/verify").send({
      challengeToken: secondLogin.body.challengeToken,
      code
    });
    expect(verified.status).toBe(200);
    expect(verified.body.user.role).toBe("admin");

    const replay = await request(app).post("/api/v1/auth/mfa/verify").send({
      challengeToken: secondLogin.body.challengeToken,
      code
    });
    expect(replay.status).toBe(401);
  });

  it("rejects invalid registration and duplicate accounts", async () => {
    const payload = {
      name: "Rasa Guest",
      phone: "9876543210",
      email: "guest@cafe.test",
      password: "StrongPass123",
      confirmPassword: "DifferentPass123"
    };

    expect((await request(app).post("/api/v1/auth/register").send(payload)).status).toBe(422);

    payload.confirmPassword = payload.password;
    expect((await request(app).post("/api/v1/auth/register").send(payload)).status).toBe(201);
    expect((await request(app).post("/api/v1/auth/register").send(payload)).status).toBe(409);
  });
});
