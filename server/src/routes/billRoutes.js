import { Router } from "express";
import { z } from "zod";
import Bill from "../models/Bill.js";
import Order from "../models/Order.js";
import RewardTransaction from "../models/RewardTransaction.js";
import User from "../models/User.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { createInvoicePdf, finalizeBillPayment, generateBill, isStreakVoucherAvailable, STREAK_REWARD_RULES } from "../services/billingService.js";
import { invalidateAnalyticsCache } from "../services/analyticsCache.js";
import { notifyAdmins, notifyUser } from "../services/notificationService.js";

const router = Router();

router.get("/mine", requireAuth, async (req, res, next) => {
  try {
    res.json({ bills: await Bill.find({ userId: req.user.id }).sort({ createdAt: -1 }) });
  } catch (error) {
    next(error);
  }
});

router.get("/", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    res.json({ bills: await Bill.find().populate("userId", "name email").sort({ createdAt: -1 }) });
  } catch (error) {
    next(error);
  }
});

router.get("/rewards", requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select("rewardPoints currentStreak lastStreakBusinessDay streakVoucherUnlocked streakVoucherExpiresAt");
    const transactions = await RewardTransaction.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(50);
    res.json({
      wallet: user,
      transactions,
      program: {
        ...STREAK_REWARD_RULES,
        voucherEligible: isStreakVoucherAvailable(user)
      }
    });
  } catch (error) {
    next(error);
  }
});

router.get("/pending-customers", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const groups = await Order.aggregate([
      { $match: { status: "Served", paymentStatus: "Pending", billId: null } },
      { $group: { _id: "$userId", count: { $sum: 1 }, total: { $sum: "$totalAmount" }, orderIds: { $push: "$_id" }, voucherRequested: { $max: "$streakVoucherRequested" } } },
      { $sort: { _id: 1 } },
      { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "customer" } },
      { $unwind: "$customer" },
      { $project: { orderIds: 1, count: 1, total: 1, voucherRequested: 1, name: "$customer.name", email: "$customer.email" } }
    ]);
    res.json({ customers: groups });
  } catch (error) {
    next(error);
  }
});

router.get("/customers/:userId/orders", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const orders = await Order.find({ userId: req.params.userId })
      .sort({ createdAt: -1 })
      .select("orderCode tableId items totalAmount status paymentStatus createdAt billId");
    res.json({ orders });
  } catch (error) {
    next(error);
  }
});

router.get("/customers/:userId/history", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const [orders, bills] = await Promise.all([
      Order.find({ userId: req.params.userId }).sort({ createdAt: -1 }).select("orderCode tableId items subtotal taxAmount totalAmount status paymentStatus createdAt billId"),
      Bill.find({ userId: req.params.userId }).sort({ createdAt: -1 }).select("invoiceNumber subtotal taxTotal discountApplied finalPayable status createdAt paidAt")
    ]);
    res.json({ orders, bills });
  } catch (error) {
    next(error);
  }
});

router.post("/customers/:userId/generate", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const parsed = z.object({
      orderIds: z.array(z.string()).optional(),
      redeemStreakVoucher: z.boolean().default(false)
    }).safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid bill request", issues: parsed.error.flatten() });
    const bill = await generateBill({
      userId: req.params.userId,
      orderIds: parsed.data.orderIds,
      generatedBy: req.user.id,
      redeemStreakVoucher: parsed.data.redeemStreakVoucher
    });
    await Promise.all([
      invalidateAnalyticsCache(),
      notifyUser(req.params.userId, {
        type: "bill-generated",
        title: "Your bill is ready",
        message: `Invoice ${bill.invoiceNumber} is ready for payment.`,
        link: "/user/bills"
      })
    ]);
    res.status(201).json({ bill });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/pay", requireAuth, async (req, res, next) => {
  try {
    const parsed = z.object({ paymentMethod: z.enum(["DemoOnline", "Cash"]).default("DemoOnline") }).safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid payment method" });

    const existing = await Bill.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: "Bill not found" });
    if (!existing.userId.equals(req.user._id) && req.user.role !== "admin") {
      return res.status(403).json({ message: "Insufficient permissions" });
    }
    if (req.user.role !== "admin" && parsed.data.paymentMethod !== "DemoOnline") {
      return res.status(403).json({ message: "Customers can only use DemoOnline payment" });
    }
    const result = await finalizeBillPayment(existing.id, parsed.data.paymentMethod);
    await Promise.all([
      invalidateAnalyticsCache(),
      notifyAdmins({
        type: "bill-paid",
        title: "Bill paid",
        message: `${result.bill.invoiceNumber} was paid by ${parsed.data.paymentMethod}.`,
        link: "/admin/billing"
      })
    ]);
    res.json({ bill: result.bill, pointsEarned: result.earnPoints });
  } catch (error) {
    next(error);
  }
});

router.get("/:id/details", requireAuth, async (req, res, next) => {
  try {
    const bill = await Bill.findById(req.params.id);
    if (!bill) return res.status(404).json({ message: "Bill not found" });
    if (!bill.userId.equals(req.user._id) && req.user.role !== "admin") return res.status(403).json({ message: "Insufficient permissions" });
    const orders = await Order.find({ _id: { $in: bill.orderIds } }).select("orderCode tableId items subtotal taxAmount totalAmount");
    res.json({ bill, orders });
  } catch (error) {
    next(error);
  }
});

router.get("/:id/invoice", requireAuth, async (req, res, next) => {
  try {
    const bill = await Bill.findById(req.params.id);
    if (!bill) return res.status(404).json({ message: "Invoice not found" });
    if (!bill.userId.equals(req.user._id) && req.user.role !== "admin") {
      return res.status(403).json({ message: "Insufficient permissions" });
    }
    if (bill.status !== "Paid") return res.status(409).json({ message: "Invoice is available after payment" });

    const pdf = await createInvoicePdf(bill.id);
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${bill.invoiceNumber}.pdf"`
    });
    res.send(pdf);
  } catch (error) {
    next(error);
  }
});

export default router;
