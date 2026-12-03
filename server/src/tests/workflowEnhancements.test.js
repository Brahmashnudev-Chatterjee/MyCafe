import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import Bill from "../models/Bill.js";
import Category from "../models/Category.js";
import Expense from "../models/Expense.js";
import Ingredient from "../models/Ingredient.js";
import MenuItem from "../models/MenuItem.js";
import Notification from "../models/Notification.js";
import Offer from "../models/Offer.js";
import Order from "../models/Order.js";
import User from "../models/User.js";
import { signAccessToken } from "../middleware/auth.js";
import { resetAnalyticsCacheForTests } from "../services/analyticsCache.js";

let mongo;
const app = createApp();

beforeAll(async () => {
  process.env.JWT_ACCESS_SECRET = "test-access-secret-at-least-32-characters";
  process.env.JWT_REFRESH_SECRET = "test-refresh-secret-at-least-32-characters";
  process.env.MFA_ENCRYPTION_KEY = "b".repeat(64);
  process.env.CLIENT_URL = "http://localhost:5173";
  delete process.env.REDIS_URL;
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

beforeEach(async () => {
  resetAnalyticsCacheForTests();
  await Promise.all([Bill.deleteMany({}), Category.deleteMany({}), Expense.deleteMany({}), Ingredient.deleteMany({}), MenuItem.deleteMany({}), Notification.deleteMany({}), Offer.deleteMany({}), Order.deleteMany({}), User.deleteMany({})]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

async function createUser(email, role = "user", extras = {}) {
  return User.create({ name: email.split("@")[0], email, phone: `${Math.floor(Math.random() * 1e10)}`.padStart(10, "0"), passwordHash: await bcrypt.hash("StrongPass123", 12), role, mfaEnabled: role === "admin", ...extras });
}

function agent(user) {
  const cookie = `cafe_rasa_access=${signAccessToken(user)}`;
  return {
    get: (path) => request(app).get(path).set("Cookie", cookie),
    post: (path) => request(app).post(path).set("Cookie", cookie),
    patch: (path) => request(app).patch(path).set("Cookie", cookie),
    delete: (path) => request(app).delete(path).set("Cookie", cookie)
  };
}

describe("workflow enhancements", () => {
  it("lets admins recover hidden items and remove items without changing order history", async () => {
    const admin = agent(await createUser("menu-admin@cafe.test", "admin"));
    const customer = agent(await createUser("menu-customer@cafe.test"));
    const category = await Category.create({ name: "Lunch" });
    const item = await MenuItem.create({ categoryId: category.id, name: "Paneer sandwich", price: 200 });
    const itemPath = `/api/v1/menu/items/${item.id}`;
    const categoryPath = `/api/v1/menu/categories/${category.id}`;
    const publicItems = async () => (await request(app).get("/api/v1/menu/catalog")).body.items;
    const adminItems = async () => (await admin.get("/api/v1/menu/items")).body.items;
    const checkout = (key) => customer.post("/api/v1/orders/checkout").send({
      tableId: "T-02", idempotencyKey: key, items: [{ itemType: "menu", refId: item.id, qty: 1 }]
    });

    expect((await customer.get("/api/v1/menu/items")).status).toBe(403);
    expect((await customer.delete(`${itemPath}?permanent=true`)).status).toBe(403);
    expect((await publicItems()).map((entry) => entry._id)).toEqual([item.id]);

    // Existing Hide callers can still use DELETE without a query flag.
    expect((await admin.delete(itemPath)).body.item.isActive).toBe(false);
    expect(await publicItems()).toEqual([]);
    expect(await adminItems()).toMatchObject([{ _id: item.id, categoryId: category.id, isActive: false }]);
    expect((await admin.delete(categoryPath)).status).toBe(409);
    expect((await admin.patch(itemPath).send({ name: "Grilled paneer sandwich" })).body.item.isActive).toBe(false);
    expect((await checkout("hidden-item-order")).status).toBe(422);
    expect((await admin.patch(itemPath).send({ isActive: true })).body.item.isActive).toBe(true);

    await Category.findByIdAndUpdate(category.id, { isActive: false });
    expect(await publicItems()).toEqual([]);
    expect((await checkout("hidden-category-order")).status).toBe(422);
    expect(await adminItems()).toHaveLength(1);
    await Category.findByIdAndUpdate(category.id, { isActive: true });
    const order = await checkout("before-item-deletion");
    expect(order.status).toBe(201);

    expect((await admin.delete(`${itemPath}?permanent=true`)).status).toBe(204);
    expect(await adminItems()).toEqual([]);
    expect(await publicItems()).toEqual([]);
    expect((await admin.patch(itemPath).send({ isActive: true })).status).toBe(404);
    expect((await checkout("deleted-item-order")).status).toBe(422);
    expect((await admin.delete(categoryPath)).status).toBe(204);
    const history = await customer.get("/api/v1/orders/mine");
    expect(history.body.orders[0].items[0]).toMatchObject({
      refId: item.id, name: "Grilled paneer sandwich", unitPrice: 200
    });
  });

  it("persists order, bill, and payment notifications and honours a customer voucher request", async () => {
    const admin = await createUser("notify-admin@cafe.test", "admin");
    const customer = await createUser("notify-customer@cafe.test", "user", {
      rewardPoints: 105,
      currentStreak: 0,
      streakVoucherUnlocked: true,
      streakVoucherExpiresAt: new Date("2099-01-01T00:00:00.000Z")
    });
    const category = await Category.create({ name: "Coffee" });
    const item = await MenuItem.create({ categoryId: category._id, name: "Voucher Coffee", price: 200, taxRate: 5, rewardPoints: 15 });
    const customerAgent = agent(customer);
    const adminAgent = agent(admin);

    // Match legacy production databases that retained a non-sparse unique
    // orderNumber index from an earlier schema revision. A historical record
    // without that field must not prevent a current checkout from succeeding.
    await Order.collection.dropIndex("orderNumber_1").catch(() => {});
    await Order.collection.createIndex({ orderNumber: 1 }, { unique: true, name: "orderNumber_1" });
    await Order.collection.insertOne({
      orderCode: "CR-LEGACY-0001",
      userId: customer._id,
      tableId: "T-00",
      items: [],
      subtotal: 0,
      taxAmount: 0,
      discountAmount: 0,
      totalAmount: 0,
      status: "Served",
      paymentStatus: "Paid",
      idempotencyKey: "legacy-order-key",
      createdAt: new Date(),
      updatedAt: new Date()
    });

    const checkout = await customerAgent.post("/api/v1/orders/checkout").send({ tableId: "T-10", idempotencyKey: "workflow-voucher-001", redeemStreakVoucher: true, items: [{ itemType: "menu", refId: item.id, qty: 1 }] });
    expect(checkout.status).toBe(201);
    expect(checkout.body.order.orderNumber).toBe(checkout.body.order.orderCode);
    expect(checkout.body.order.streakVoucherRequested).toBe(true);
    const adminNotifications = await adminAgent.get("/api/v1/notifications");
    const newOrderNotification = adminNotifications.body.notifications.find((item) => item.type === "order-created");
    expect(newOrderNotification).toBeTruthy();
    expect((await adminAgent.patch(`/api/v1/notifications/${newOrderNotification._id}/read`).send({})).status).toBe(200);

    expect((await adminAgent.patch(`/api/v1/orders/${checkout.body.order._id}/status`).send({ status: "Prepared" })).status).toBe(200);
    expect((await customerAgent.get("/api/v1/notifications")).body.notifications.some((item) => item.type === "order-status")).toBe(true);
    expect((await adminAgent.patch(`/api/v1/orders/${checkout.body.order._id}/status`).send({ status: "Served" })).status).toBe(200);

    const generated = await adminAgent.post(`/api/v1/bills/customers/${customer.id}/generate`).send({});
    expect(generated.status).toBe(201);
    expect(generated.body.bill.pointsRedeemed).toBe(105);
    expect((await customerAgent.get("/api/v1/notifications")).body.notifications.some((item) => item.type === "bill-generated")).toBe(true);
    expect((await customerAgent.post(`/api/v1/bills/${generated.body.bill._id}/pay`).send({ paymentMethod: "DemoOnline" })).status).toBe(200);
    expect((await adminAgent.get("/api/v1/notifications")).body.notifications.some((item) => item.type === "bill-paid")).toBe(true);
  });

  it("caches analytics and invalidates it after an expense, while category, offer, and restock controls persist", async () => {
    const admin = await createUser("catalog-admin@cafe.test", "admin");
    const adminAgent = agent(admin);
    const month = new Date().toISOString().slice(0, 7);
    expect((await adminAgent.get(`/api/v1/admin/analytics?month=${month}`)).headers["x-analytics-cache"]).toBe("MISS");
    expect((await adminAgent.get(`/api/v1/admin/analytics?month=${month}`)).headers["x-analytics-cache"]).toBe("HIT");
    expect((await adminAgent.post("/api/v1/admin/expenses").send({ category: "Utilities", title: "Internet", amount: 999 })).status).toBe(201);
    expect((await adminAgent.get(`/api/v1/admin/analytics?month=${month}`)).headers["x-analytics-cache"]).toBe("MISS");

    const category = await adminAgent.post("/api/v1/menu/categories").send({ name: "Cold drinks", description: "Iced", bannerUrl: null, isActive: true, displayOrder: 1 });
    expect(category.status).toBe(201);
    expect(category.body.category.slug).toBe("cold-drinks");
    const editedCategory = await adminAgent.patch(`/api/v1/menu/categories/${category.body.category._id}`).send({ name: "Iced drinks", isActive: false });
    expect(editedCategory.status).toBe(200);
    expect(editedCategory.body.category.slug).toBe("iced-drinks");

    const ingredient = await adminAgent.post("/api/v1/menu/ingredients").send({ name: "Milk", unit: "ml", stockQty: 10, reorderThreshold: 5, costPerUnit: 2 });
    const restock = await adminAgent.post(`/api/v1/menu/ingredients/${ingredient.body.ingredient._id}/restock`).send({ quantity: 15, unitCost: 3 });
    expect(restock.status).toBe(201);
    expect(restock.body.ingredient.stockQty).toBe(25);
    expect(restock.body.expense.category).toBe("InventoryRestock");

    const offer = await adminAgent.post("/api/v1/menu/offers").send({ title: "Iced combo", description: "Coffee and snack", tierType: "custom", price: 250, taxRate: 5, wifiHours: 1, deviceMultiplier: 1, rewardPoints: 12, isActive: true, validUntil: null });
    expect(offer.status).toBe(201);
    expect((await adminAgent.patch(`/api/v1/menu/offers/${offer.body.offer._id}`).send({ rewardPoints: 20 })).body.offer.rewardPoints).toBe(20);
    expect((await adminAgent.delete(`/api/v1/menu/offers/${offer.body.offer._id}`)).body.offer.isActive).toBe(false);
  });
});
