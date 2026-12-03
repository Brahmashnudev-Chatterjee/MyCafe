import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import User from "../models/User.js";
import Order from "../models/Order.js";
import Bill from "../models/Bill.js";
import RewardTransaction from "../models/RewardTransaction.js";
import Review from "../models/Review.js";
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
  await Promise.all([User.deleteMany({}), Order.deleteMany({}), Bill.deleteMany({}), RewardTransaction.deleteMany({}), Review.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

async function createAccount({ email, role = "user", rewardPoints = 0, currentStreak = 0 }) {
  const passwordHash = await bcrypt.hash("StrongPass123", 12);
  return User.create({
    name: email.split("@")[0],
    email,
    phone: String(Math.floor(Math.random() * 1e10)).padStart(10, "0"),
    passwordHash,
    role,
    mfaEnabled: role === "admin",
    rewardPoints,
    currentStreak
  });
}

async function signedAgent(email) {
  const user = await User.findOne({ email });
  const cookie = `cafe_rasa_access=${signAccessToken(user)}`;
  return {
    get: (path) => request(app).get(path).set("Cookie", cookie),
    post: (path) => request(app).post(path).set("Cookie", cookie),
    patch: (path) => request(app).patch(path).set("Cookie", cookie)
  };
}

async function createServedOrder(user, key, { offer = true, points = 15, amount = 200 } = {}) {
  return Order.create({
    orderCode: `CR-${key}`,
    userId: user._id,
    tableId: "T-04",
    items: [{ itemType: offer ? "offer" : "menu", refId: new mongoose.Types.ObjectId(), name: "Rasa Combo", qty: 1, unitPrice: amount, pointsEarned: points }],
    subtotal: amount,
    taxAmount: amount * 0.05,
    discountAmount: 0,
    totalAmount: amount * 1.05,
    status: "Served",
    idempotencyKey: key
  });
}

describe("Phase 4 consolidated bills, payment, rewards and reviews", () => {
  it("consolidates served orders, awards points once and serves a PDF invoice", async () => {
    const user = await createAccount({ email: "billing-user@cafe.test" });
    const admin = await createAccount({ email: "billing-admin@cafe.test", role: "admin" });
    const first = await createServedOrder(user, "phase4-order-01");
    const second = await createServedOrder(user, "phase4-order-02", { offer: false, points: 2, amount: 100 });
    const adminAgent = await signedAgent(admin.email);

    const generated = await adminAgent.post(`/api/v1/bills/customers/${user.id}/generate`).send({});
    expect(generated.status).toBe(201);
    expect(generated.body.bill.orderIds).toHaveLength(2);
    expect(generated.body.bill.finalPayable).toBe(315);
    expect((await Order.findById(first.id)).billId.toString()).toBe(generated.body.bill._id);
    expect((await Order.findById(second.id)).billId.toString()).toBe(generated.body.bill._id);

    const userAgent = await signedAgent(user.email);
    const paid = await userAgent.post(`/api/v1/bills/${generated.body.bill._id}/pay`).send({ paymentMethod: "DemoOnline" });
    expect(paid.status).toBe(200);
    expect(paid.body.pointsEarned).toBe(17);
    expect((await User.findById(user.id)).rewardPoints).toBe(17);
    expect((await Order.findById(first.id)).paymentStatus).toBe("Paid");
    expect(await RewardTransaction.countDocuments({ referenceBillId: generated.body.bill._id, type: "Earn" })).toBe(1);

    expect((await userAgent.post(`/api/v1/bills/${generated.body.bill._id}/pay`).send({ paymentMethod: "DemoOnline" })).status).toBe(409);
    const invoice = await userAgent.get(`/api/v1/bills/${generated.body.bill._id}/invoice`);
    expect(invoice.status).toBe(200);
    expect(invoice.headers["content-type"]).toContain("application/pdf");
    expect(invoice.body.subarray(0, 4).toString()).toBe("%PDF");
  });

  it("rejects voucher redemption without eligibility and applies the 105-point streak voucher", async () => {
    const user = await createAccount({ email: "voucher-user@cafe.test", rewardPoints: 50, currentStreak: 6 });
    const admin = await createAccount({ email: "voucher-admin@cafe.test", role: "admin" });
    const order = await createServedOrder(user, "phase4-voucher-order", { points: 15, amount: 200 });
    const adminAgent = await signedAgent(admin.email);

    const ineligible = await adminAgent.post(`/api/v1/bills/customers/${user.id}/generate`).send({ redeemStreakVoucher: true });
    expect(ineligible.status).toBe(409);

    await User.updateOne({ _id: user.id }, {
      $set: {
        rewardPoints: 105,
        currentStreak: 0,
        streakVoucherUnlocked: true,
        streakVoucherExpiresAt: new Date("2099-01-01T00:00:00.000Z")
      }
    });
    const generated = await adminAgent.post(`/api/v1/bills/customers/${user.id}/generate`).send({ redeemStreakVoucher: true });
    expect(generated.status).toBe(201);
    expect(generated.body.bill.discountApplied).toBe(200);
    expect(generated.body.bill.finalPayable).toBe(10);
    expect((await User.findById(user.id)).rewardPoints).toBe(0);

    const userAgent = await signedAgent(user.email);
    expect((await userAgent.post(`/api/v1/bills/${generated.body.bill._id}/pay`).send({ paymentMethod: "DemoOnline" })).status).toBe(200);
    expect(await RewardTransaction.countDocuments({ referenceBillId: generated.body.bill._id, type: "Redeem" })).toBe(1);
    expect((await Order.findById(order.id)).paymentStatus).toBe("Paid");
  });

  it("supports review ownership, likes and comments", async () => {
    const author = await createAccount({ email: "review-author@cafe.test" });
    const guest = await createAccount({ email: "review-guest@cafe.test" });
    const authorAgent = await signedAgent(author.email);
    const guestAgent = await signedAgent(guest.email);
    const created = await authorAgent.post("/api/v1/reviews").send({ rating: 5, title: "Warm visit", content: "Loved the coffee and hospitality." });
    expect(created.status).toBe(201);

    const forbiddenEdit = await guestAgent.patch(`/api/v1/reviews/${created.body.review._id}`).send({ rating: 2, title: "Edited", content: "Trying to edit." });
    expect(forbiddenEdit.status).toBe(404);
    expect((await guestAgent.post(`/api/v1/reviews/${created.body.review._id}/like`)).body.liked).toBe(true);
    const commented = await guestAgent.post(`/api/v1/reviews/${created.body.review._id}/comments`).send({ text: "Thanks for sharing!" });
    expect(commented.status).toBe(201);
    expect(commented.body.review.comments).toHaveLength(1);
  });
});
