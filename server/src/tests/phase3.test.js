import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import bcrypt from "bcryptjs";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import User from "../models/User.js";
import Category from "../models/Category.js";
import Ingredient from "../models/Ingredient.js";
import MenuItem from "../models/MenuItem.js";
import Offer from "../models/Offer.js";
import Order from "../models/Order.js";
import { signAccessToken } from "../middleware/auth.js";

let mongo;
const app = createApp();

beforeAll(async () => {
  process.env.JWT_ACCESS_SECRET = "test-access-secret-at-least-32-characters";
  process.env.JWT_REFRESH_SECRET = "test-refresh-secret-at-least-32-characters";
  process.env.CLIENT_URL = "http://localhost:5173";
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Category.deleteMany({}), Ingredient.deleteMany({}), MenuItem.deleteMany({}), Offer.deleteMany({}), Order.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

async function seedGuest() {
  const passwordHash = await bcrypt.hash("StrongPass123", 12);
  return User.create({ name: "Phase Guest", email: "phase3@cafe.test", phone: "9876543210", passwordHash });
}

async function loginAgent(agent) {
  await agent.post("/api/v1/auth/login").send({ email: "phase3@cafe.test", password: "StrongPass123" });
}

describe("Phase 3 menu and kitchen", () => {
  it("deducts recipe stock once and enforces idempotent checkout", async () => {
    await seedGuest();
    const category = await Category.create({ name: "Coffee" });
    const ingredient = await Ingredient.create({ name: "Coffee Beans", unit: "g", stockQty: 100, reorderThreshold: 10, costPerUnit: 2 });
    const item = await MenuItem.create({ categoryId: category._id, name: "Cold Coffee", price: 180, taxRate: 5, rewardPoints: 10, recipe: [{ ingredientId: ingredient._id, qtyRequired: 18 }] });

    const agent = request.agent(app);
    await loginAgent(agent);
    const payload = { tableId: "T-04", idempotencyKey: "phase3-idempotency-001", items: [{ itemType: "menu", refId: item.id, qty: 2 }] };
    const first = await agent.post("/api/v1/orders/checkout").send(payload);
    const second = await agent.post("/api/v1/orders/checkout").send(payload);

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.duplicate).toBe(true);
    expect(await Order.countDocuments()).toBe(1);
    expect((await Ingredient.findById(ingredient._id)).stockQty).toBe(64);
  });

  it("rejects insufficient stock and enforces Process Prepared Served transitions", async () => {
    await seedGuest();
    const category = await Category.create({ name: "Coffee" });
    const ingredient = await Ingredient.create({ name: "Milk", unit: "ml", stockQty: 100, reorderThreshold: 10, costPerUnit: 1 });
    const item = await MenuItem.create({ categoryId: category._id, name: "Latte", price: 150, taxRate: 5, recipe: [{ ingredientId: ingredient._id, qtyRequired: 200 }] });

    const agent = request.agent(app);
    await loginAgent(agent);
    const blocked = await agent.post("/api/v1/orders/checkout").send({ tableId: "T-01", idempotencyKey: "phase3-insufficient-001", items: [{ itemType: "menu", refId: item.id, qty: 1 }] });
    expect(blocked.status).toBe(409);

    const passwordHash = await bcrypt.hash("AdminPass123", 12);
    const admin = await User.create({ name: "Phase Admin", email: "phase3-admin@cafe.test", phone: "9876543211", passwordHash, role: "admin", mfaEnabled: true });
    const order = await Order.create({ orderCode: "CR-TEST-0001", userId: admin._id, tableId: "T-02", items: [{ itemType: "menu", refId: item._id, name: "Latte", qty: 1, unitPrice: 150, pointsEarned: 0 }], subtotal: 150, taxAmount: 7.5, discountAmount: 0, totalAmount: 157.5, idempotencyKey: "phase3-status-001" });
    const adminCookie = `cafe_rasa_access=${signAccessToken(admin)}`;

    const servedJump = await request(app).patch(`/api/v1/orders/${order.id}/status`)
      .set("Cookie", adminCookie).send({ status: "Served" });
    expect(servedJump.status).toBe(409);

    const prepared = await request(app).patch(`/api/v1/orders/${order.id}/status`)
      .set("Cookie", adminCookie).send({ status: "Prepared" });
    expect(prepared.status).toBe(200);
    const served = await request(app).patch(`/api/v1/orders/${order.id}/status`)
      .set("Cookie", adminCookie).send({ status: "Served" });
    expect(served.status).toBe(200);
  });
});
