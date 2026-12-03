import { Router } from "express";
import { z } from "zod";
import Order from "../models/Order.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { calculateOrderPrices, calculateOfferOrder, deductMenuRecipe } from "../services/inventoryService.js";
import { emitToAdmins, emitToUser } from "../sockets/socket.js";
import { invalidateAnalyticsCache } from "../services/analyticsCache.js";
import { notifyAdmins, notifyUser } from "../services/notificationService.js";
import User from "../models/User.js";
import { isStreakVoucherAvailable } from "../services/billingService.js";

const router = Router();

function orderCode() {
  const date = new Date();
  const day = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, "0");
  return `CR-${day}-${random}`;
}

const checkoutSchema = z.object({
  tableId: z.string().trim().min(1).max(30),
  idempotencyKey: z.string().trim().min(8).max(100),
  redeemStreakVoucher: z.boolean().default(false),
  items: z.array(z.object({
    itemType: z.enum(["menu", "offer"]),
    refId: z.string(),
    qty: z.number().int().min(1)
  })).min(1)
});

router.post("/checkout", requireAuth, async (req, res, next) => {
  try {
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid checkout", issues: parsed.error.flatten() });

    const existing = await Order.findOne({ idempotencyKey: parsed.data.idempotencyKey, userId: req.user.id });
    if (existing) return res.status(200).json({ order: existing, duplicate: true });

    if (parsed.data.redeemStreakVoucher) {
      const user = await User.findById(req.user.id).select("rewardPoints streakVoucherUnlocked streakVoucherExpiresAt");
      if (!isStreakVoucherAvailable(user)) {
        return res.status(409).json({ message: "The 7-day streak voucher is not available" });
      }
    }

    let totals = { items: [], subtotal: 0, taxAmount: 0, totalAmount: 0 };
    for (const input of parsed.data.items) {
      const computed = input.itemType === "offer" ? await calculateOfferOrder(input) : await calculateOrderPrices([input]);
      totals.items.push(...computed.items);
      totals.subtotal += computed.subtotal;
      totals.taxAmount += computed.taxAmount;
      totals.totalAmount += computed.totalAmount;
    }

    await deductMenuRecipe(totals.items);
    const code = orderCode();
    const order = await Order.create({
      orderCode: code,
      orderNumber: code,
      userId: req.user.id,
      tableId: parsed.data.tableId,
      items: totals.items,
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      discountAmount: 0,
      totalAmount: totals.totalAmount,
      streakVoucherRequested: parsed.data.redeemStreakVoucher,
      idempotencyKey: parsed.data.idempotencyKey
    });

    emitToAdmins("order:created", order);
    emitToUser(order.userId.toString(), "order:created", order);
    await Promise.all([
      invalidateAnalyticsCache(),
      notifyAdmins({
        type: "order-created",
        title: "New table order",
        message: `${order.orderCode} was placed for table ${order.tableId}.`,
        link: "/admin/kitchen"
      })
    ]);
    res.status(201).json({ order });
  } catch (error) {
    next(error);
  }
});

router.get("/mine", requireAuth, async (req, res, next) => {
  try {
    res.json({ orders: await Order.find({ userId: req.user.id }).sort({ createdAt: -1 }) });
  } catch (error) {
    next(error);
  }
});

router.get("/", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const filter = req.sanitizedQuery.status ? { status: req.sanitizedQuery.status } : {};
    res.json({ orders: await Order.find(filter).populate("userId", "name email").sort({ createdAt: 1 }) });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id/status", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const parsed = z.object({ status: z.enum(["Prepared", "Served"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid order status" });

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });
    const allowed = order.status === "Process" && parsed.data.status === "Prepared"
      || order.status === "Prepared" && parsed.data.status === "Served";
    if (!allowed) return res.status(409).json({ message: "Order status transition is not allowed" });

    order.status = parsed.data.status;
    await order.save();
    emitToAdmins("order:status", order);
    emitToUser(order.userId.toString(), "order:status", order);
    await notifyUser(order.userId, {
      type: "order-status",
      title: `Order ${order.orderCode} is ${order.status}`,
      message: `Your table ${order.tableId} order has moved to ${order.status}.`,
      link: "/user/orders"
    });
    res.json({ order });
  } catch (error) {
    next(error);
  }
});

export default router;
