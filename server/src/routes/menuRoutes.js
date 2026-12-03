import { Router } from "express";
import { z } from "zod";
import Category from "../models/Category.js";
import Ingredient from "../models/Ingredient.js";
import MenuItem from "../models/MenuItem.js";
import Offer from "../models/Offer.js";
import Expense from "../models/Expense.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { invalidateAnalyticsCache } from "../services/analyticsCache.js";
import { roundMoney } from "../services/inventoryService.js";

const router = Router();

function categorySlug(name) {
  return name.toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

router.get("/catalog", async (req, res, next) => {
  try {
    const categories = await Category.find({ isActive: true }).sort({ displayOrder: 1, name: 1 });
    const items = await MenuItem.find({
      isActive: true,
      deletedAt: null,
      categoryId: { $in: categories.map((category) => category._id) }
    }).populate("categoryId", "name").sort({ name: 1 });
    const offers = await Offer.find({ isActive: true, $or: [{ validUntil: null }, { validUntil: { $gte: new Date() } }] }).sort({ price: 1 });
    res.json({ categories, items, offers });
  } catch (error) {
    next(error);
  }
});

const categorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  bannerUrl: z.string().nullish(),
  description: z.string().max(500).default(""),
  isActive: z.boolean().default(true),
  displayOrder: z.number().int().min(0).default(0)
});

router.post("/categories", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid category", issues: parsed.error.flatten() });
    res.status(201).json({ category: await Category.create({ ...parsed.data, slug: categorySlug(parsed.data.name) }) });
  } catch (error) {
    next(error);
  }
});

router.get("/categories", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    res.json({ categories: await Category.find().sort({ displayOrder: 1, name: 1 }) });
  } catch (error) {
    next(error);
  }
});

router.patch("/categories/:id", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const parsed = categorySchema.partial().safeParse(req.body);
    if (!parsed.success || Object.keys(parsed.data).length === 0) return res.status(422).json({ message: "Invalid category update" });
    const update = parsed.data.name ? { ...parsed.data, slug: categorySlug(parsed.data.name) } : parsed.data;
    const category = await Category.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!category) return res.status(404).json({ message: "Category not found" });
    res.json({ category });
  } catch (error) {
    next(error);
  }
});

router.delete("/categories/:id", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    if (await MenuItem.exists({ categoryId: req.params.id, deletedAt: null })) {
      return res.status(409).json({ message: "Move or delete the menu items in this category first, including hidden items." });
    }
    const category = await Category.findByIdAndDelete(req.params.id);
    if (!category) return res.status(404).json({ message: "Category not found" });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
const menuFields = {
  categoryId: objectId,
  name: z.string().trim().min(2).max(160),
  description: z.string().max(1000),
  price: z.number().min(0),
  taxRate: z.number().min(0).max(100),
  imageUrl: z.string().nullish(),
  isActive: z.boolean(),
  rewardPoints: z.number().int().min(0),
  recipe: z.array(z.object({ ingredientId: objectId, qtyRequired: z.number().min(0) }))
};
const menuSchema = z.object(menuFields).partial({
  description: true, taxRate: true, isActive: true, rewardPoints: true, recipe: true
});

router.get("/items", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const items = await MenuItem.find({ deletedAt: null }).sort({ name: 1, _id: 1 });
    res.json({ items });
  } catch (error) {
    next(error);
  }
});

router.post("/items", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const parsed = menuSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid menu item", issues: parsed.error.flatten() });
    if (!(await Category.exists({ _id: parsed.data.categoryId }))) {
      return res.status(422).json({ message: "Select an existing category." });
    }
    res.status(201).json({ item: await MenuItem.create(parsed.data) });
  } catch (error) {
    next(error);
  }
});

router.patch("/items/:id", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    if (!objectId.safeParse(req.params.id).success) return res.status(404).json({ message: "Menu item not found" });
    const parsed = menuSchema.partial().safeParse(req.body);
    if (!parsed.success || Object.keys(parsed.data).length === 0) return res.status(422).json({ message: "Invalid menu item update" });
    if (parsed.data.categoryId && !(await Category.exists({ _id: parsed.data.categoryId }))) {
      return res.status(422).json({ message: "Select an existing category." });
    }
    const item = await MenuItem.findOneAndUpdate(
      { _id: req.params.id, deletedAt: null }, parsed.data, { new: true, runValidators: true }
    );
    if (!item) return res.status(404).json({ message: "Menu item not found" });
    res.json({ item });
  } catch (error) {
    next(error);
  }
});

router.delete("/items/:id", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    if (!objectId.safeParse(req.params.id).success) return res.status(404).json({ message: "Menu item not found" });
    // Older clients use DELETE without a query flag as their reversible Hide action.
    const permanent = req.query.permanent === "true";
    const update = permanent ? { isActive: false, deletedAt: new Date() } : { isActive: false };
    const item = await MenuItem.findOneAndUpdate({ _id: req.params.id, deletedAt: null }, update, { new: true });
    if (!item) return res.status(404).json({ message: "Menu item not found" });
    if (permanent) return res.status(204).end();
    res.json({ item });
  } catch (error) {
    next(error);
  }
});

const ingredientSchema = z.object({
  name: z.string().trim().min(1),
  unit: z.enum(["g", "ml", "pcs"]),
  stockQty: z.number().min(0),
  reorderThreshold: z.number().min(0),
  costPerUnit: z.number().min(0)
});

router.get("/ingredients", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    res.json({ ingredients: await Ingredient.find().sort({ name: 1 }) });
  } catch (error) {
    next(error);
  }
});

router.post("/ingredients", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const parsed = ingredientSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid ingredient", issues: parsed.error.flatten() });
    res.status(201).json({ ingredient: await Ingredient.create(parsed.data) });
  } catch (error) {
    next(error);
  }
});

router.patch("/ingredients/:id", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const parsed = ingredientSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid ingredient", issues: parsed.error.flatten() });
    const ingredient = await Ingredient.findByIdAndUpdate(req.params.id, parsed.data, { new: true, runValidators: true });
    if (!ingredient) return res.status(404).json({ message: "Ingredient not found" });
    res.json({ ingredient });
  } catch (error) {
    next(error);
  }
});

router.post("/ingredients/:id/restock", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const parsed = z.object({ quantity: z.number().positive(), unitCost: z.number().min(0).optional(), expenseDate: z.iso.datetime().optional() }).safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid restock", issues: parsed.error.flatten() });
    const ingredient = await Ingredient.findById(req.params.id);
    if (!ingredient) return res.status(404).json({ message: "Ingredient not found" });
    const unitCost = parsed.data.unitCost ?? ingredient.costPerUnit;
    const updated = await Ingredient.findOneAndUpdate(
      { _id: ingredient.id },
      { $inc: { stockQty: parsed.data.quantity }, $set: { costPerUnit: unitCost } },
      { new: true }
    );
    try {
      const expense = await Expense.create({
        category: "InventoryRestock",
        title: `Restock: ${ingredient.name}`,
        amount: roundMoney(parsed.data.quantity * unitCost),
        expenseDate: parsed.data.expenseDate ? new Date(parsed.data.expenseDate) : new Date()
      });
      await invalidateAnalyticsCache();
      res.status(201).json({ ingredient: updated, expense });
    } catch (error) {
      await Ingredient.updateOne({ _id: ingredient.id }, { $inc: { stockQty: -parsed.data.quantity }, $set: { costPerUnit: ingredient.costPerUnit } });
      throw error;
    }
  } catch (error) {
    next(error);
  }
});

const offerSchema = z.object({
  title: z.string().trim().min(2),
  description: z.string().default(""),
  tierType: z.enum(["tier1", "tier2", "tier3", "custom"]),
  price: z.number().min(0),
  taxRate: z.number().min(0).max(100).default(5),
  wifiHours: z.number().min(0),
  deviceMultiplier: z.number().refine((value) => [1, 2, 3].includes(value)),
  rewardPoints: z.number().int().min(0),
  isActive: z.boolean().default(true),
  validUntil: z.string().datetime().nullable().optional()
});

router.post("/offers", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const parsed = offerSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ message: "Invalid offer", issues: parsed.error.flatten() });
    const data = parsed.data.validUntil ? { ...parsed.data, validUntil: new Date(parsed.data.validUntil) } : parsed.data;
    res.status(201).json({ offer: await Offer.create(data) });
  } catch (error) {
    next(error);
  }
});

router.get("/offers", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    res.json({ offers: await Offer.find().sort({ price: 1, createdAt: -1 }) });
  } catch (error) {
    next(error);
  }
});

router.patch("/offers/:id", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const parsed = offerSchema.partial().safeParse(req.body);
    if (!parsed.success || Object.keys(parsed.data).length === 0) return res.status(422).json({ message: "Invalid offer update" });
    const values = parsed.data.validUntil ? { ...parsed.data, validUntil: new Date(parsed.data.validUntil) } : parsed.data;
    const offer = await Offer.findByIdAndUpdate(req.params.id, values, { new: true, runValidators: true });
    if (!offer) return res.status(404).json({ message: "Offer not found" });
    res.json({ offer });
  } catch (error) {
    next(error);
  }
});

router.delete("/offers/:id", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const offer = await Offer.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
    if (!offer) return res.status(404).json({ message: "Offer not found" });
    res.json({ offer });
  } catch (error) {
    next(error);
  }
});

export default router;
