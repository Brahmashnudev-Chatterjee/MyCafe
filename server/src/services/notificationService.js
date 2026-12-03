import Notification from "../models/Notification.js";
import User from "../models/User.js";
import { emitToAdmins, emitToUser } from "../sockets/socket.js";

function payload(notification) {
  return notification.toObject ? notification.toObject() : notification;
}

export async function notifyUser(recipientId, details) {
  const notification = await Notification.create({ recipientId, ...details });
  const item = payload(notification);
  emitToUser(recipientId.toString(), "notification:new", item);
  return item;
}

export async function notifyAdmins(details) {
  const admins = await User.find({ role: "admin", isActive: { $ne: false } }).select("_id");
  if (!admins.length) return [];
  const notifications = await Notification.insertMany(admins.map((admin) => ({ recipientId: admin._id, ...details })));
  const items = notifications.map(payload);
  for (const item of items) emitToUser(item.recipientId.toString(), "notification:new", item);
  emitToAdmins("notifications:refresh", { count: items.length });
  return items;
}
