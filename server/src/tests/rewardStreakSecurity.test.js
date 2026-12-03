import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import Bill from "../models/Bill.js";
import Order from "../models/Order.js";
import RewardTransaction from "../models/RewardTransaction.js";
import User from "../models/User.js";
import { signAccessToken } from "../middleware/auth.js";
import { createUser } from "../services/authService.js";
import { finalizeBillPayment, generateBill } from "../services/billingService.js";

let mongo;
let sequence = 0;
const app = createApp();

beforeAll(async () => {
  process.env.JWT_ACCESS_SECRET = "test-access-secret-at-least-32-characters";
  process.env.JWT_REFRESH_SECRET = "test-refresh-secret-at-least-32-characters";
  process.env.CLIENT_URL = "http://localhost:5173";
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

beforeEach(async () => {
  sequence = 0;
  await Promise.all([
    RewardTransaction.deleteMany({}),
    Bill.deleteMany({}),
    Order.deleteMany({}),
    User.deleteMany({})
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

async function account({ role = "user", ...values } = {}) {
  sequence += 1;
  return User.create({
    name: values.name || `Reward user ${sequence}`,
    email: values.email || `reward-${sequence}@cafe.test`,
    phone: values.phone || String(9000000000 + sequence),
    passwordHash: await bcrypt.hash("StrongPass123", 4),
    role,
    mfaEnabled: role === "admin",
    ...values
  });
}

function auth(user) {
  return `cafe_rasa_access=${signAccessToken(user)}`;
}

async function orderFor(user, { subtotal = 200, offer = true, points = 0, status = "Served" } = {}) {
  sequence += 1;
  const taxAmount = Math.round(subtotal * 0.05 * 100) / 100;
  return Order.create({
    orderCode: `CR-REWARD-${sequence}`,
    orderNumber: `CR-REWARD-${sequence}`,
    userId: user._id,
    tableId: "T-07",
    items: [{
      itemType: offer ? "offer" : "menu",
      refId: new mongoose.Types.ObjectId(),
      name: offer ? "Qualifying daily offer" : "Menu item",
      qty: 1,
      unitPrice: subtotal,
      pointsEarned: points
    }],
    subtotal,
    taxAmount,
    discountAmount: 0,
    totalAmount: subtotal + taxAmount,
    status,
    idempotencyKey: `reward-order-${sequence}`
  });
}

async function payVisit(user, admin, paidAt, options = {}) {
  const order = await orderFor(user, options);
  sequence += 1;
  const bill = await Bill.create({
    invoiceNumber: `CR-REWARD-BILL-${sequence}`,
    userId: user._id,
    orderIds: [order._id],
    subtotal: order.subtotal,
    taxTotal: order.taxAmount,
    finalPayable: order.totalAmount,
    generatedBy: admin._id
  });
  await Order.updateOne({ _id: order._id }, { $set: { billId: bill._id } });
  await finalizeBillPayment(bill.id, "DemoOnline", { now: paidAt });
  return { order, bill };
}

describe("Rasa Reward Points and Super Order Streak anti-cheat controls", () => {
  it("normalizes phone numbers and rejects a differently formatted duplicate server-side", async () => {
    const first = await createUser({
      name: "Phone owner",
      email: "phone-owner@cafe.test",
      phone: "98765 43210",
      password: "StrongPass123"
    });
    expect(first.phone).toBe("+919876543210");

    await expect(createUser({
      name: "Duplicate phone",
      email: "duplicate-phone@cafe.test",
      phone: "+91-98765-43210",
      password: "StrongPass123"
    })).rejects.toMatchObject({ status: 409 });
  });

  it("rejects a voucher API request for 105 points with only a six-day streak", async () => {
    const admin = await account({ role: "admin" });
    const customer = await account({ rewardPoints: 105, currentStreak: 6 });
    await orderFor(customer);

    const response = await request(app)
      .post(`/api/v1/bills/customers/${customer.id}/generate`)
      .set("Cookie", auth(admin))
      .send({ redeemStreakVoucher: true });

    expect(response.status).toBe(409);
    expect(response.body.message).toMatch(/voucher is not available/i);
    expect((await User.findById(customer.id)).rewardPoints).toBe(105);
  });

  it("keeps the wallet after a missed business day, restarts at day one, and unlocks only after seven new consecutive days", async () => {
    const admin = await account({ role: "admin" });
    const customer = await account({
      rewardPoints: 73,
      currentStreak: 6,
      lastStreakBusinessDay: "2026-01-01"
    });

    await payVisit(customer, admin, new Date("2026-01-03T06:00:00.000Z"));
    let wallet = await User.findById(customer.id);
    expect(wallet.rewardPoints).toBe(73);
    expect(wallet.currentStreak).toBe(1);
    expect(wallet.lastStreakBusinessDay).toBe("2026-01-03");
    expect(wallet.streakVoucherUnlocked).toBe(false);

    for (let day = 4; day <= 9; day += 1) {
      await payVisit(customer, admin, new Date(`2026-01-${String(day).padStart(2, "0")}T06:00:00.000Z`));
    }

    wallet = await User.findById(customer.id);
    expect(wallet.rewardPoints).toBe(73);
    expect(wallet.currentStreak).toBe(0);
    expect(wallet.lastStreakBusinessDay).toBe("2026-01-09");
    expect(wallet.streakVoucherUnlocked).toBe(true);
    expect(wallet.streakVoucherExpiresAt.toISOString()).toBe("2026-01-16T06:00:00.000Z");
  });

  it("allows only one streak increment for multiple paid orders in the same 04:00-04:00 IST business day", async () => {
    const admin = await account({ role: "admin" });
    const customer = await account();

    // 23:55 IST and 00:15 IST are both part of the 10 March business day.
    await payVisit(customer, admin, new Date("2026-03-10T18:25:00.000Z"));
    await payVisit(customer, admin, new Date("2026-03-10T18:45:00.000Z"));

    const wallet = await User.findById(customer.id);
    expect(wallet.currentStreak).toBe(1);
    expect(wallet.lastStreakBusinessDay).toBe("2026-03-10");
    expect(wallet.visitCount).toBe(2);
  });

  it("does not advance a streak for a sub-₹200 non-offer bill, while a ₹200 subtotal does", async () => {
    const admin = await account({ role: "admin" });
    const customer = await account();

    await payVisit(customer, admin, new Date("2026-04-05T06:00:00.000Z"), { offer: false, subtotal: 199.99 });
    let wallet = await User.findById(customer.id);
    expect(wallet.currentStreak).toBe(0);
    expect(wallet.lastStreakBusinessDay).toBeNull();

    await payVisit(customer, admin, new Date("2026-04-06T06:00:00.000Z"), { offer: false, subtotal: 200 });
    wallet = await User.findById(customer.id);
    expect(wallet.currentStreak).toBe(1);
    expect(wallet.lastStreakBusinessDay).toBe("2026-04-06");
  });

  it("atomically redeems an unlocked voucher only once when requests race", async () => {
    const admin = await account({ role: "admin" });
    const customer = await account({
      rewardPoints: 105,
      streakVoucherUnlocked: true,
      streakVoucherExpiresAt: new Date("2026-12-31T00:00:00.000Z")
    });
    const first = await orderFor(customer);
    const second = await orderFor(customer);
    const now = new Date("2026-06-01T06:00:00.000Z");

    const results = await Promise.allSettled([
      generateBill({ userId: customer.id, orderIds: [first.id], generatedBy: admin.id, redeemStreakVoucher: true, now }),
      generateBill({ userId: customer.id, orderIds: [second.id], generatedBy: admin.id, redeemStreakVoucher: true, now })
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((result) => result.status === "rejected");
    expect(rejected.reason.status).toBe(409);
    const wallet = await User.findById(customer.id);
    expect(wallet.rewardPoints).toBe(0);
    expect(wallet.streakVoucherUnlocked).toBe(false);
    expect(await Bill.countDocuments({ userId: customer.id })).toBe(1);
  });

  it("keeps a newly unlocked voucher valid for its full week even when the next business day is skipped", async () => {
    const admin = await account({ role: "admin" });
    const customer = await account({ rewardPoints: 105 });
    for (let day = 1; day <= 7; day += 1) {
      await payVisit(customer, admin, new Date(`2026-02-${String(day).padStart(2, "0")}T06:00:00.000Z`));
    }

    let wallet = await User.findById(customer.id);
    expect(wallet.streakVoucherUnlocked).toBe(true);
    expect(wallet.currentStreak).toBe(0);

    // No qualifying visit is paid on 8 February. A later bill can still use
    // the Day-7 voucher before its 14 February expiry.
    const redeemableOrder = await orderFor(customer);
    const generated = await generateBill({
      userId: customer.id,
      orderIds: [redeemableOrder.id],
      generatedBy: admin.id,
      redeemStreakVoucher: true,
      now: new Date("2026-02-09T06:00:00.000Z")
    });
    expect(generated.pointsRedeemed).toBe(105);

    wallet = await User.findById(customer.id);
    expect(wallet.rewardPoints).toBe(0);
    expect(wallet.streakVoucherUnlocked).toBe(false);
  });

  it("credits neither wallet points nor a streak when a bill is not linked to served orders", async () => {
    const admin = await account({ role: "admin" });
    const customer = await account();
    const order = await orderFor(customer, { status: "Process", points: 25 });
    const bill = await Bill.create({
      invoiceNumber: "CR-UNSERVED-TEST",
      userId: customer._id,
      orderIds: [order._id],
      subtotal: order.subtotal,
      taxTotal: order.taxAmount,
      finalPayable: order.totalAmount,
      generatedBy: admin._id
    });
    await Order.updateOne({ _id: order._id }, { $set: { billId: bill._id } });

    await expect(finalizeBillPayment(bill.id, "DemoOnline", { now: new Date("2026-06-02T06:00:00.000Z") }))
      .rejects.toMatchObject({ status: 409 });
    const wallet = await User.findById(customer.id);
    expect(wallet.rewardPoints).toBe(0);
    expect(wallet.currentStreak).toBe(0);
  });
});
