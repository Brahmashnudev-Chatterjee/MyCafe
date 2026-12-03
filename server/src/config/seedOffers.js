import Offer from "../models/Offer.js";

export async function ensureDefaultOffers() {
  const defaults = [
    { title: "Cold Coffee + Snack", description: "Cold coffee, snack and one-hour single-device Wi-Fi", tierType: "tier1", price: 200, taxRate: 5, wifiHours: 1, deviceMultiplier: 1, rewardPoints: 15, isActive: true },
    { title: "Coffee + Snack Duo", description: "Coffee, snack and one-hour two-device Wi-Fi", tierType: "tier2", price: 400, taxRate: 5, wifiHours: 1, deviceMultiplier: 2, rewardPoints: 20, isActive: true },
    { title: "Coffee + Snack Feast", description: "Coffee, snack and one-hour three-device Wi-Fi", tierType: "tier3", price: 500, taxRate: 5, wifiHours: 1, deviceMultiplier: 3, rewardPoints: 25, isActive: true }
  ];
  for (const offer of defaults) {
    await Offer.updateOne({ tierType: offer.tierType }, { $setOnInsert: offer }, { upsert: true });
  }
}
