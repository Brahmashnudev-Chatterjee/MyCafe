import Ingredient from "../models/Ingredient.js";
import MenuItem from "../models/MenuItem.js";
import Category from "../models/Category.js";

export function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function calculateOrderPrices(items) {
  let subtotal = 0;
  let taxAmount = 0;
  const normalized = [];

  for (const input of items) {
    const item = input.itemType === "menu"
      ? await MenuItem.findOne({ _id: input.refId, isActive: true, deletedAt: null })
      : null;
    if (!item || !(await Category.exists({ _id: item.categoryId, isActive: true }))) {
      throw Object.assign(new Error("A menu item is unavailable"), { status: 422 });
    }

    const qty = Number(input.qty);
    if (!Number.isInteger(qty) || qty < 1) throw Object.assign(new Error("Invalid quantity"), { status: 422 });
    const lineSubtotal = roundMoney(item.price * qty);
    subtotal += lineSubtotal;
    taxAmount += roundMoney(lineSubtotal * (item.taxRate / 100));
    normalized.push({
      itemType: "menu",
      refId: item._id,
      name: item.name,
      qty,
      unitPrice: item.price,
      pointsEarned: item.rewardPoints * qty
    });
  }

  subtotal = roundMoney(subtotal);
  taxAmount = roundMoney(taxAmount);
  return { items: normalized, subtotal, taxAmount, totalAmount: roundMoney(subtotal + taxAmount) };
}

export async function calculateOfferOrder(input) {
  const Offer = (await import("../models/Offer.js")).default;
  const offer = await Offer.findOne({ _id: input.refId, isActive: true });
  if (!offer) throw Object.assign(new Error("Offer is unavailable"), { status: 422 });
  const qty = Number(input.qty);
  if (!Number.isInteger(qty) || qty < 1) throw Object.assign(new Error("Invalid quantity"), { status: 422 });

  const subtotal = roundMoney(offer.price * qty);
  return {
    items: [{
      itemType: "offer",
      refId: offer._id,
      name: offer.title,
      qty,
      unitPrice: offer.price,
      pointsEarned: offer.rewardPoints * qty
    }],
    subtotal,
    taxAmount: roundMoney(subtotal * (offer.taxRate / 100)),
    totalAmount: roundMoney(subtotal * (1 + offer.taxRate / 100))
  };
}

export async function deductMenuRecipe(items) {
  const menuItems = await MenuItem.find({
    _id: { $in: items.filter((item) => item.itemType === "menu").map((item) => item.refId) }
  }).select("recipe");

  const requirements = new Map();
  for (const item of menuItems) {
    const ordered = items.find((orderedItem) => orderedItem.refId.equals(item._id));
    for (const recipe of item.recipe) {
      const key = recipe.ingredientId.toString();
      requirements.set(key, (requirements.get(key) || 0) + recipe.qtyRequired * ordered.qty);
    }
  }

  const deducted = [];
  for (const [ingredientId, quantity] of requirements) {
    const ingredient = await Ingredient.findOneAndUpdate(
      { _id: ingredientId, stockQty: { $gte: quantity } },
      { $inc: { stockQty: -quantity } },
      { new: true }
    );
    if (!ingredient) {
      for (const previous of deducted) {
        await Ingredient.updateOne({ _id: previous.id }, { $inc: { stockQty: previous.quantity } });
      }
      throw Object.assign(new Error("Insufficient ingredient stock"), { status: 409 });
    }
    deducted.push({ id: ingredientId, quantity });
  }
}
