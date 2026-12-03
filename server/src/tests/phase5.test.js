import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import Bill from "../models/Bill.js";
import Blog from "../models/Blog.js";
import Enquiry from "../models/Enquiry.js";
import Expense from "../models/Expense.js";
import Order from "../models/Order.js";
import User from "../models/User.js";
import { signAccessToken } from "../middleware/auth.js";
import { generateTotpCode } from "../services/mfaService.js";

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
  await Promise.all([Bill.deleteMany({}), Blog.deleteMany({}), Enquiry.deleteMany({}), Expense.deleteMany({}), Order.deleteMany({}), User.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

async function createUser({ email, role = "user" }) {
  return User.create({
    name: email.split("@")[0],
    email,
    phone: String(Math.floor(Math.random() * 1e10)).padStart(10, "0"),
    passwordHash: await bcrypt.hash("StrongPass123", 12),
    role,
    mfaEnabled: role === "admin"
  });
}

function agent(user) {
  const token = signAccessToken(user);
  return {
    get: (path) => request(app).get(path).set("Cookie", `cafe_rasa_access=${token}`),
    post: (path) => request(app).post(path).set("Cookie", `cafe_rasa_access=${token}`),
    patch: (path) => request(app).patch(path).set("Cookie", `cafe_rasa_access=${token}`),
    delete: (path) => request(app).delete(path).set("Cookie", `cafe_rasa_access=${token}`)
  };
}

describe("Phase 5 admin operations", () => {
  it("calculates monthly KPIs and sales/expenditure EDA", async () => {
    const admin = await createUser({ email: "analytics-admin@cafe.test", role: "admin" });
    const customer = await createUser({ email: "analytics-customer@cafe.test" });
    const now = new Date();
    const bill = await Bill.create({
      invoiceNumber: "CR-ANALYTICS-001",
      userId: customer._id,
      orderIds: [new mongoose.Types.ObjectId()],
      subtotal: 200,
      taxTotal: 10,
      finalPayable: 210,
      status: "Paid",
      paymentMethod: "DemoOnline",
      paidAt: now,
      generatedBy: admin._id
    });
    await Order.create({
      orderCode: "CR-ANALYTICS-ORDER",
      userId: customer._id,
      tableId: "T-01",
      items: [{ itemType: "offer", refId: new mongoose.Types.ObjectId(), name: "Wi-Fi Combo", qty: 1, unitPrice: 200, pointsEarned: 15 }],
      subtotal: 200,
      taxAmount: 10,
      totalAmount: 210,
      status: "Served",
      billId: bill._id,
      paymentStatus: "Paid",
      idempotencyKey: "phase5-analytics-key"
    });
    await Expense.create({ category: "Payroll", title: "Barista payroll", basePay: 18000, amount: 18000, expenseDate: now });

    const response = await agent(admin).get(`/api/v1/admin/analytics?month=${now.toISOString().slice(0, 7)}`);
    expect(response.status).toBe(200);
    expect(response.body.kpis.totalMonthlySales).toBe(210);
    expect(response.body.kpis.totalMonthlyExpenditure).toBe(18000);
    expect(response.body.kpis.netMargin).toBe(-17790);
    expect(response.body.kpis.registeredCustomers).toBe(1);
    expect(response.body.salesBreakdown).toEqual([{ name: "Offers", value: 200 }]);
    expect(response.body.trend).toHaveLength(6);
  });

  it("calculates payroll and rejects deductions greater than pay", async () => {
    const admin = await createUser({ email: "payroll-admin@cafe.test", role: "admin" });
    const adminAgent = agent(admin);
    const valid = await adminAgent.post("/api/v1/admin/expenses").send({
      category: "Payroll",
      title: "Asha salary",
      staffMemberName: "Asha",
      basePay: 20000,
      bonus: 1000,
      deductions: 500
    });
    expect(valid.status).toBe(201);
    expect(valid.body.expense.amount).toBe(20500);

    const invalid = await adminAgent.post("/api/v1/admin/expenses").send({
      category: "Payroll",
      title: "Invalid payroll",
      basePay: 100,
      bonus: 0,
      deductions: 101
    });
    expect(invalid.status).toBe(422);
    expect(await Expense.countDocuments()).toBe(1);
  });

  it("revokes sessions on role changes, restricts user creation and soft-deactivates accounts", async () => {
    const admin = await createUser({ email: "users-admin@cafe.test", role: "admin" });
    const customer = await createUser({ email: "managed-user@cafe.test" });
    const adminAgent = agent(admin);
    const customerAgent = agent(customer);

    expect((await adminAgent.post("/api/v1/admin/users").send({ name: "Injected User" })).status).toBe(404);
    expect((await adminAgent.get("/api/v1/admin/users?q=managed")).body.users).toHaveLength(1);
    expect((await customerAgent.get("/api/v1/admin/users")).status).toBe(403);

    const promoted = await adminAgent.patch(`/api/v1/admin/users/${customer.id}/role`).send({ role: "admin" });
    expect(promoted.status).toBe(200);
    expect((await customerAgent.get("/api/v1/admin/users")).status).toBe(401);

    const newSession = request.agent(app);
    const mfaEnrollment = await newSession.post("/api/v1/auth/login").send({ email: customer.email, password: "StrongPass123" });
    expect(mfaEnrollment.status).toBe(200);
    expect(mfaEnrollment.body.mfaSetupRequired).toBe(true);
    expect((await newSession.post("/api/v1/auth/mfa/setup").send({
      challengeToken: mfaEnrollment.body.challengeToken,
      code: generateTotpCode(mfaEnrollment.body.secret, Math.floor(Date.now() / 30_000))
    })).status).toBe(200);
    expect((await newSession.post("/api/v1/auth/refresh")).status).toBe(200);
    expect((await newSession.get("/api/v1/admin/users")).status).toBe(200);

    const freshCustomerToken = await User.findById(customer.id).select("+refreshTokenVersion");
    const activeCustomerAgent = agent(freshCustomerToken);
    expect((await adminAgent.patch(`/api/v1/admin/users/${customer.id}/role`).send({ role: "user" })).status).toBe(200);
    expect((await activeCustomerAgent.get("/api/v1/admin/users")).status).toBe(401);

    const finalTokenUser = await User.findById(customer.id).select("+refreshTokenVersion");
    expect((await adminAgent.delete(`/api/v1/admin/users/${customer.id}`)).status).toBe(204);
    expect((await User.findById(customer.id)).isActive).toBe(false);
    expect((await agent(finalTokenUser).get("/api/v1/auth/me")).status).toBe(401);
  });

  it("publishes blogs and resolves enquiries through the admin inbox", async () => {
    const admin = await createUser({ email: "cms-admin@cafe.test", role: "admin" });
    const adminAgent = agent(admin);
    const blog = await adminAgent.post("/api/v1/admin/blogs").send({
      title: "Coffee Notes",
      slug: "coffee-notes",
      summary: "A short note from the café.",
      content: "The story of a carefully brewed cup.",
      coverImageUrl: null,
      isPublished: true
    });
    expect(blog.status).toBe(201);
    expect((await request(app).get("/api/v1/public/blogs")).body.blogs).toHaveLength(1);

    const enquiry = await Enquiry.create({
      name: "Guest",
      email: "guest@example.com",
      phone: "9876543210",
      subject: "Private event",
      message: "I would like to ask about a private event."
    });
    const resolved = await adminAgent.patch(`/api/v1/admin/enquiries/${enquiry.id}`).send({ status: "Resolved" });
    expect(resolved.status).toBe(200);
    expect(resolved.body.enquiry.status).toBe("Resolved");
    expect((await adminAgent.get("/api/v1/admin/enquiries?status=Resolved")).body.enquiries).toHaveLength(1);
  });
});
