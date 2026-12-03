import { Router } from "express";
import { z } from "zod";
import Bill from "../models/Bill.js";
import Blog from "../models/Blog.js";
import Enquiry from "../models/Enquiry.js";
import Expense from "../models/Expense.js";
import Order from "../models/Order.js";
import User, { normalizePhone } from "../models/User.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { calculatePayroll } from "../services/expenseService.js";
import { roundMoney } from "../services/inventoryService.js";
import { getAnalyticsCache, invalidateAnalyticsCache, setAnalyticsCache } from "../services/analyticsCache.js";

const router = Router();
router.use(requireAuth, requireRole("admin"));

function monthRange(monthValue) {
  const month = monthValue || new Date().toISOString().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(month)) {
    throw Object.assign(new Error("Month must use YYYY-MM format"), { status: 422 });
  }
  const [year, monthNumber] = month.split("-").map(Number);
  if (monthNumber < 1 || monthNumber > 12) {
    throw Object.assign(new Error("Month must use YYYY-MM format"), { status: 422 });
  }
  const start = new Date(Date.UTC(year, monthNumber - 1, 1));
  const end = new Date(Date.UTC(year, monthNumber, 1));
  return { month, start, end };
}

function monthLabel(date) {
  return date.toISOString().slice(0, 7);
}

router.get("/analytics", async (req, res, next) => {
  try {
    const { month, start, end } = monthRange(req.sanitizedQuery.month);
    const cacheKey = `cafe-rasa:analytics:${month}`;
    const cached = await getAnalyticsCache(cacheKey);
    if (cached) {
      res.set("X-Analytics-Cache", "HIT");
      return res.json(cached);
    }
    const now = new Date();
    const localDate = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(now);
    const parts = Object.fromEntries(localDate.map(({ type, value }) => [type, value]));
    const todayStart = new Date(`${parts.year}-${parts.month}-${parts.day}T00:00:00+05:30`);
    const tomorrowStart = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);

    const [monthlyBills, monthlyExpenses, todayOrders, registeredCustomers, paidBillsInMonth] = await Promise.all([
      Bill.aggregate([
        { $match: { status: "Paid", paidAt: { $gte: start, $lt: end } } },
        { $group: { _id: null, sales: { $sum: "$finalPayable" }, count: { $sum: 1 } } }
      ]),
      Expense.aggregate([
        { $match: { expenseDate: { $gte: start, $lt: end } } },
        { $group: { _id: null, expenditure: { $sum: "$amount" } } }
      ]),
      Order.countDocuments({ createdAt: { $gte: todayStart, $lt: tomorrowStart } }),
      User.countDocuments({ role: "user", isActive: { $ne: false } }),
      Bill.find({ status: "Paid", paidAt: { $gte: start, $lt: end } }).select("_id")
    ]);

    const sales = roundMoney(monthlyBills[0]?.sales || 0);
    const expenditure = roundMoney(monthlyExpenses[0]?.expenditure || 0);
    const margin = roundMoney(sales - expenditure);

    const trendStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 5, 1));
    const [salesTrend, expenseTrend, salesBreakdown] = await Promise.all([
      Bill.aggregate([
        { $match: { status: "Paid", paidAt: { $gte: trendStart, $lt: end } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } }, sales: { $sum: "$finalPayable" } } }
      ]),
      Expense.aggregate([
        { $match: { expenseDate: { $gte: trendStart, $lt: end } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$expenseDate" } }, expenditure: { $sum: "$amount" } } }
      ]),
      Order.aggregate([
        { $match: { paymentStatus: "Paid", billId: { $in: paidBillsInMonth.map((bill) => bill._id) } } },
        { $unwind: "$items" },
        { $group: { _id: "$items.itemType", sales: { $sum: { $multiply: ["$items.unitPrice", "$items.qty"] } } } }
      ])
    ]);

    const trend = [];
    for (let offset = 5; offset >= 0; offset -= 1) {
      const date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - offset, 1));
      const label = monthLabel(date);
      trend.push({
        month: label,
        sales: roundMoney(salesTrend.find((entry) => entry._id === label)?.sales || 0),
        expenditure: roundMoney(expenseTrend.find((entry) => entry._id === label)?.expenditure || 0)
      });
    }

    const response = {
      month,
      kpis: { totalMonthlySales: sales, todayOrders, registeredCustomers, totalMonthlyExpenditure: expenditure, netMargin: margin },
      trend,
      salesBreakdown: salesBreakdown.map((entry) => ({
        name: entry._id === "offer" ? "Offers" : "Custom Menu",
        value: roundMoney(entry.sales)
      }))
    };
    await setAnalyticsCache(cacheKey, response);
    res.set("X-Analytics-Cache", "MISS");
    res.json(response);
  } catch (error) {
    next(error);
  }
});

router.get("/users", async (req, res, next) => {
  try {
    const parsed = z.object({
      q: z.string().trim().max(100).optional(),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(25),
      includeInactive: z.enum(["true", "false"]).default("false")
    }).safeParse(req.sanitizedQuery);
    if (!parsed.success) return res.status(422).json({ message: "Invalid user search parameters" });

    const filter = {};
    if (parsed.data.includeInactive !== "true") filter.isActive = { $ne: false };
    if (parsed.data.q) {
      const regex = new RegExp(parsed.data.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
    }
    const [users, total] = await Promise.all([
      User.find(filter).select("name email phone role isActive visitCount totalSpent createdAt").sort({ createdAt: -1 })
        .skip((parsed.data.page - 1) * parsed.data.limit).limit(parsed.data.limit),
      User.countDocuments(filter)
    ]);
    res.json({
      users: users.map((user) => ({ ...user.toObject(), isActive: user.isActive !== false })),
      total,
      page: parsed.data.page,
      limit: parsed.data.limit
    });
  } catch (error) {
    next(error);
  }
});

router.patch("/users/:id", async (req, res, next) => {
  try {
    const parsed = z.object({
      name: z.string().trim().min(2).max(100),
      phone: z.string().trim().min(7).max(20)
    }).strict().safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Only name and phone can be edited", issues: parsed.error.flatten() });
    let phone;
    try {
      phone = normalizePhone(parsed.data.phone);
    } catch (cause) {
      return res.status(422).json({ message: cause.message });
    }
    if (await User.exists({ _id: { $ne: req.params.id }, phone })) {
      return res.status(409).json({ message: "An account with this phone number already exists" });
    }
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, isActive: { $ne: false } },
      { $set: { ...parsed.data, phone } },
      { new: true, runValidators: true }
    ).select("name email phone role isActive visitCount totalSpent createdAt");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({ user });
  } catch (error) {
    next(error);
  }
});

router.patch("/users/:id/role", async (req, res, next) => {
  try {
    const parsed = z.object({ role: z.enum(["user", "admin"]) }).strict().safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid role change" });
    if (req.params.id === req.user.id) return res.status(409).json({ message: "You cannot change your own role" });

    const target = await User.findOne({ _id: req.params.id, isActive: { $ne: false } }).select("+refreshTokenVersion");
    if (!target) return res.status(404).json({ message: "User not found" });
    if (target.role === parsed.data.role) return res.status(409).json({ message: "User already has this role" });
    if (target.role === "admin" && parsed.data.role === "user") {
      const adminCount = await User.countDocuments({ role: "admin", isActive: { $ne: false } });
      if (adminCount <= 1) return res.status(409).json({ message: "The last active admin cannot be demoted" });
    }

    target.role = parsed.data.role;
    target.refreshTokenVersion = (target.refreshTokenVersion || 0) + 1;
    await target.save();
    res.json({ user: { id: target.id, name: target.name, email: target.email, role: target.role } });
  } catch (error) {
    next(error);
  }
});

router.delete("/users/:id", async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) return res.status(409).json({ message: "You cannot deactivate your own account" });
    const target = await User.findOne({ _id: req.params.id, isActive: { $ne: false } }).select("+refreshTokenVersion");
    if (!target) return res.status(404).json({ message: "User not found" });
    if (target.role === "admin" && await User.countDocuments({ role: "admin", isActive: { $ne: false } }) <= 1) {
      return res.status(409).json({ message: "The last active admin cannot be deactivated" });
    }
    target.isActive = false;
    target.refreshTokenVersion = (target.refreshTokenVersion || 0) + 1;
    await target.save();
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

const expenseSchema = z.object({
  category: z.enum(["Payroll", "InventoryRestock", "Utilities", "Rent"]),
  title: z.string().trim().min(2).max(160),
  staffMemberName: z.string().trim().max(100).nullish(),
  basePay: z.number().min(0).default(0),
  bonus: z.number().min(0).default(0),
  deductions: z.number().min(0).default(0),
  amount: z.number().min(0).optional(),
  expenseDate: z.iso.datetime().optional()
});

router.get("/expenses", async (req, res, next) => {
  try {
    const { start, end } = monthRange(req.sanitizedQuery.month);
    res.json({ expenses: await Expense.find({ expenseDate: { $gte: start, $lt: end } }).sort({ expenseDate: -1 }) });
  } catch (error) {
    next(error);
  }
});

router.post("/expenses", async (req, res, next) => {
  try {
    const parsed = expenseSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid expense", issues: parsed.error.flatten() });
    const data = parsed.data;
    const amount = data.category === "Payroll"
      ? calculatePayroll(data)
      : data.amount;
    if (!Number.isFinite(amount)) return res.status(422).json({ message: "Expense amount is required" });
    const expense = await Expense.create({
      ...data,
      amount,
      expenseDate: data.expenseDate ? new Date(data.expenseDate) : new Date()
    });
    await invalidateAnalyticsCache();
    res.status(201).json({ expense });
  } catch (error) {
    next(error);
  }
});

router.patch("/expenses/:id", async (req, res, next) => {
  try {
    const parsed = expenseSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid expense", issues: parsed.error.flatten() });
    const data = parsed.data;
    const amount = data.category === "Payroll" ? calculatePayroll(data) : data.amount;
    if (!Number.isFinite(amount)) return res.status(422).json({ message: "Expense amount is required" });
    const expense = await Expense.findByIdAndUpdate(
      req.params.id,
      { ...data, amount, expenseDate: data.expenseDate ? new Date(data.expenseDate) : new Date() },
      { new: true, runValidators: true }
    );
    if (!expense) return res.status(404).json({ message: "Expense not found" });
    await invalidateAnalyticsCache();
    res.json({ expense });
  } catch (error) {
    next(error);
  }
});

router.delete("/expenses/:id", async (req, res, next) => {
  try {
    const expense = await Expense.findByIdAndDelete(req.params.id);
    if (!expense) return res.status(404).json({ message: "Expense not found" });
    await invalidateAnalyticsCache();
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

const blogSchema = z.object({
  title: z.string().trim().min(2).max(160),
  slug: z.string().trim().min(2).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  summary: z.string().trim().min(2).max(500),
  content: z.string().trim().min(2).max(20000),
  coverImageUrl: z.url().nullable().optional().refine((value) => !value || new URL(value).protocol === "https:", "Cover image URL must use HTTPS"),
  isPublished: z.boolean()
});

router.get("/blogs", async (req, res, next) => {
  try {
    res.json({ blogs: await Blog.find().sort({ updatedAt: -1 }) });
  } catch (error) {
    next(error);
  }
});

router.post("/blogs", async (req, res, next) => {
  try {
    const parsed = blogSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid blog", issues: parsed.error.flatten() });
    const blog = await Blog.create({ ...parsed.data, authorId: req.user.id });
    res.status(201).json({ blog });
  } catch (error) {
    next(error);
  }
});

router.patch("/blogs/:id", async (req, res, next) => {
  try {
    const parsed = blogSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid blog", issues: parsed.error.flatten() });
    const blog = await Blog.findByIdAndUpdate(req.params.id, parsed.data, { new: true, runValidators: true });
    if (!blog) return res.status(404).json({ message: "Blog not found" });
    res.json({ blog });
  } catch (error) {
    next(error);
  }
});

router.delete("/blogs/:id", async (req, res, next) => {
  try {
    const blog = await Blog.findByIdAndDelete(req.params.id);
    if (!blog) return res.status(404).json({ message: "Blog not found" });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

router.get("/enquiries", async (req, res, next) => {
  try {
    const parsed = z.object({ status: z.enum(["New", "Resolved"]).optional() }).safeParse(req.sanitizedQuery);
    if (!parsed.success) return res.status(422).json({ message: "Invalid enquiry status" });
    const status = parsed.data.status ? { status: parsed.data.status } : {};
    res.json({ enquiries: await Enquiry.find(status).sort({ createdAt: -1 }) });
  } catch (error) {
    next(error);
  }
});

router.patch("/enquiries/:id", async (req, res, next) => {
  try {
    const parsed = z.object({ status: z.enum(["New", "Resolved"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid enquiry status" });
    const enquiry = await Enquiry.findByIdAndUpdate(req.params.id, parsed.data, { new: true, runValidators: true });
    if (!enquiry) return res.status(404).json({ message: "Enquiry not found" });
    res.json({ enquiry });
  } catch (error) {
    next(error);
  }
});

export default router;
