import PDFDocument from "pdfkit";
import { randomUUID } from "node:crypto";
import Bill from "../models/Bill.js";
import Order from "../models/Order.js";
import RewardTransaction from "../models/RewardTransaction.js";
import User from "../models/User.js";
import { roundMoney } from "./inventoryService.js";

export const STREAK_REWARD_RULES = Object.freeze({
  daysRequired: 7,
  pointsRequired: 105,
  discountCap: 200
});

function invoiceNumber() {
  const date = new Date();
  const day = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
  return `CR-${day}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

export function businessDayInKolkata(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
  const calendarDay = `${values.year}-${values.month}-${values.day}`;
  return Number(values.hour) < 4 ? shiftBusinessDay(calendarDay, -1) : calendarDay;
}

function shiftBusinessDay(day, amount) {
  const value = new Date(`${day}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

export function isStreakVoucherAvailable(user, now = new Date()) {
  return Boolean(
    user
    && user.rewardPoints >= STREAK_REWARD_RULES.pointsRequired
    && user.streakVoucherUnlocked === true
    && user.streakVoucherExpiresAt
    && new Date(user.streakVoucherExpiresAt).getTime() >= new Date(now).getTime()
  );
}

function streakVoucherUnavailableError() {
  return Object.assign(new Error("The 7-day streak voucher is not available"), { status: 409 });
}

async function redeemStreakVoucherAtomically(userId, now) {
  return User.findOneAndUpdate(
    {
      _id: userId,
      rewardPoints: { $gte: STREAK_REWARD_RULES.pointsRequired },
      streakVoucherUnlocked: true,
      streakVoucherExpiresAt: { $gte: now }
    },
    {
      $inc: { rewardPoints: -STREAK_REWARD_RULES.pointsRequired },
      $set: { streakVoucherUnlocked: false, streakVoucherExpiresAt: null }
    },
    // Returning the pre-redemption state gives the compensation path the
    // precise expiration to restore if the bill cannot be linked to orders.
    { new: false }
  );
}

async function restoreRedeemedVoucher(userId, previousVoucher) {
  if (!previousVoucher) return;
  await User.updateOne(
    { _id: userId, streakVoucherUnlocked: false },
    {
      $inc: { rewardPoints: STREAK_REWARD_RULES.pointsRequired },
      $set: {
        streakVoucherUnlocked: true,
        streakVoucherExpiresAt: previousVoucher.streakVoucherExpiresAt
      }
    }
  );
}

export async function generateBill({ userId, orderIds, generatedBy, redeemStreakVoucher = false, now = new Date() }) {
  const filter = {
    userId,
    status: "Served",
    paymentStatus: "Pending",
    billId: null
  };
  if (orderIds?.length) filter._id = { $in: orderIds };
  const orders = await Order.find(filter).sort({ createdAt: 1 });
  if (!orders.length) throw Object.assign(new Error("No unbilled served orders found"), { status: 409 });

  if (!await User.exists({ _id: userId })) throw Object.assign(new Error("Customer not found"), { status: 404 });

  const subtotal = roundMoney(orders.reduce((sum, order) => sum + order.subtotal, 0));
  const taxTotal = roundMoney(orders.reduce((sum, order) => sum + order.taxAmount, 0));
  const pointsRedeemed = (redeemStreakVoucher || orders.some((order) => order.streakVoucherRequested)) ? STREAK_REWARD_RULES.pointsRequired : 0;
  const discountApplied = pointsRedeemed ? Math.min(STREAK_REWARD_RULES.discountCap, subtotal) : 0;
  const finalPayable = Math.max(0, roundMoney(subtotal + taxTotal - discountApplied));
  let previousVoucher = null;
  if (pointsRedeemed) {
    previousVoucher = await redeemStreakVoucherAtomically(userId, now);
    if (!previousVoucher) throw streakVoucherUnavailableError();
  }

  let bill;
  try {
    bill = await Bill.create({
      invoiceNumber: invoiceNumber(),
      userId,
      orderIds: orders.map((order) => order._id),
      subtotal,
      taxTotal,
      pointsRedeemed,
      discountApplied,
      finalPayable,
      generatedBy
    });
  } catch (error) {
    await restoreRedeemedVoucher(userId, previousVoucher);
    throw error;
  }

  const linkResult = await Order.updateMany(
    { _id: { $in: orders.map((order) => order._id) }, billId: null, paymentStatus: "Pending" },
    { $set: { billId: bill._id } }
  );
  if (linkResult.modifiedCount !== orders.length) {
    await Bill.deleteOne({ _id: bill._id });
    await restoreRedeemedVoucher(userId, previousVoucher);
    throw Object.assign(new Error("Some orders were already included in another bill"), { status: 409 });
  }
  return bill;
}

async function applyPaidBillToWallet({ bill, earnPoints, qualifiesForStreak, paidAt }) {
  const increments = {
    visitCount: 1,
    totalSpent: bill.finalPayable,
    rewardPoints: earnPoints
  };
  if (!qualifiesForStreak) {
    const user = await User.findByIdAndUpdate(bill.userId, { $inc: increments }, { new: true });
    if (!user) throw Object.assign(new Error("Customer not found"), { status: 404 });
    return user;
  }

  const paidBusinessDay = businessDayInKolkata(paidAt);
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const user = await User.findById(bill.userId).lean();
    if (!user) throw Object.assign(new Error("Customer not found"), { status: 404 });

    const previousBusinessDay = user.lastStreakBusinessDay || null;
    const update = { $inc: increments };
    const guards = [{ _id: user._id }, { currentStreak: user.currentStreak || 0 }];
    if (previousBusinessDay) guards.push({ lastStreakBusinessDay: previousBusinessDay });
    else guards.push({ $or: [{ lastStreakBusinessDay: null }, { lastStreakBusinessDay: { $exists: false } }] });

    // A second paid bill during the same business day earns normal points,
    // but it must never manufacture a second streak day.
    if (previousBusinessDay !== paidBusinessDay) {
      const isConsecutiveDay = previousBusinessDay === shiftBusinessDay(paidBusinessDay, -1);
      const nextStreak = isConsecutiveDay ? (user.currentStreak || 0) + 1 : 1;
      update.$set = { lastStreakBusinessDay: paidBusinessDay };
      if (nextStreak >= STREAK_REWARD_RULES.daysRequired) {
        update.$set.currentStreak = 0;
        update.$set.streakVoucherUnlocked = true;
        update.$set.streakVoucherExpiresAt = new Date(new Date(paidAt).getTime() + 7 * 24 * 60 * 60 * 1000);
      } else {
        update.$set.currentStreak = nextStreak;
      }
    }

    const updated = await User.findOneAndUpdate({ $and: guards }, update, { new: true });
    if (updated) return updated;
  }
  throw Object.assign(new Error("Could not record the reward visit safely; please retry"), { status: 409 });
}

export async function finalizeBillPayment(billId, paymentMethod, { now = new Date() } = {}) {
  const paidAt = new Date(now);
  const bill = await Bill.findOneAndUpdate(
    { _id: billId, status: "Generated" },
    { $set: { status: "Paid", paymentMethod, paidAt } },
    { new: true }
  );
  if (!bill) throw Object.assign(new Error("Bill is already paid or does not exist"), { status: 409 });

  const orders = await Order.find({ _id: { $in: bill.orderIds }, billId: bill._id, status: "Served", paymentStatus: "Pending" });
  if (orders.length !== bill.orderIds.length) {
    await Bill.updateOne({ _id: bill._id, status: "Paid" }, { $set: { status: "Generated", paymentMethod: null, paidAt: null } });
    throw Object.assign(new Error("Bill orders could not be reconciled"), { status: 409 });
  }

  const earnPoints = orders.reduce((sum, order) => sum + order.items.reduce((itemSum, item) => itemSum + item.pointsEarned, 0), 0);
  const qualifyingOffer = orders.some((order) => order.items.some((item) => item.itemType === "offer"));
  const qualifiesForStreak = qualifyingOffer || bill.subtotal >= 200;
  const orderPaymentResult = await Order.updateMany(
    { _id: { $in: bill.orderIds }, billId: bill._id, status: "Served", paymentStatus: "Pending" },
    { $set: { paymentStatus: "Paid" } }
  );
  if (orderPaymentResult.modifiedCount !== bill.orderIds.length) {
    await Bill.updateOne({ _id: bill._id, status: "Paid" }, { $set: { status: "Generated", paymentMethod: null, paidAt: null } });
    throw Object.assign(new Error("Bill orders could not be reconciled"), { status: 409 });
  }
  const earnedRecord = earnPoints > 0
    ? await RewardTransaction.create({ userId: bill.userId, type: "Earn", points: earnPoints, referenceBillId: bill._id, description: `Points earned on invoice ${bill.invoiceNumber}` })
    : null;
  await applyPaidBillToWallet({
    bill,
    earnPoints: earnedRecord ? earnPoints : 0,
    qualifiesForStreak,
    paidAt: bill.paidAt || paidAt
  });

  if (bill.pointsRedeemed) {
    await RewardTransaction.create({
      userId: bill.userId,
      type: "Redeem",
      points: bill.pointsRedeemed,
      referenceBillId: bill._id,
      description: `Super Order Streak voucher redeemed on ${bill.invoiceNumber}`
    });
  }
  return { bill, earnPoints };
}

function invoiceMoney(value) {
  return `INR ${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function invoiceDate(value) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(new Date(value));
}

export async function createInvoicePdf(billId) {
  const bill = await Bill.findById(billId).populate("userId", "name email phone");
  if (!bill) throw Object.assign(new Error("Invoice not found"), { status: 404 });
  const orders = await Order.find({ _id: { $in: bill.orderIds } }).sort({ createdAt: 1 });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 0,
      bufferPages: true,
      info: { Title: `Café Rasa Tax Invoice ${bill.invoiceNumber}`, Author: "Café Rasa" }
    });
    const chunks = [];
    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const margin = 48;
    const contentWidth = pageWidth - margin * 2;
    const colors = {
      espresso: "#3E2012",
      terracotta: "#8B3A1E",
      gold: "#C59B49",
      parchment: "#F7ECDD",
      cream: "#FFFCF7",
      ink: "#2F2118",
      muted: "#766456",
      line: "#E6D7C2",
      paid: "#315934"
    };
    let cursorY = 0;

    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    function drawBrandHeader(compact = false) {
      const height = compact ? 72 : 132;
      doc.rect(0, 0, pageWidth, height).fill(colors.espresso);
      doc.fillColor("#FFF9EF").font("Times-Bold").fontSize(compact ? 23 : 30).text("Café Rasa", margin, compact ? 21 : 31);
      doc.fillColor("#F2CD7B").font("Helvetica").fontSize(9).text("EVERY FLAVOUR, AN EMOTION", margin + 1, compact ? 50 : 70, { characterSpacing: 1.55 });
      doc.fillColor("#F7E5B8").font("Helvetica-Bold").fontSize(compact ? 11 : 12).text("TAX INVOICE", pageWidth - margin - 150, compact ? 25 : 36, { width: 150, align: "right", characterSpacing: 1.2 });
      if (!compact) {
        const status = bill.status === "Paid" ? "PAID" : "PAYMENT PENDING";
        const pillWidth = status === "PAID" ? 58 : 132;
        const pillX = pageWidth - margin - pillWidth;
        doc.roundedRect(pillX, 64, pillWidth, 22, 11).fill(bill.status === "Paid" ? colors.paid : colors.gold);
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(8).text(status, pillX, 71, { width: pillWidth, align: "center", characterSpacing: .65 });
      }
      cursorY = height + (compact ? 24 : 28);
    }

    function drawInfoCard(x, title, lines) {
      const width = (contentWidth - 14) / 2;
      const height = 101;
      doc.roundedRect(x, cursorY, width, height, 8).fillAndStroke(colors.cream, colors.line);
      doc.fillColor(colors.terracotta).font("Helvetica-Bold").fontSize(8).text(title, x + 14, cursorY + 14, { characterSpacing: 1.1 });
      let lineY = cursorY + 32;
      for (const line of lines) {
        doc.fillColor(line.emphasis ? colors.espresso : colors.muted).font(line.emphasis ? "Helvetica-Bold" : "Helvetica").fontSize(line.emphasis ? 11 : 9.2).text(line.value, x + 14, lineY, { width: width - 28, lineBreak: false, ellipsis: true });
        lineY += line.emphasis ? 19 : 15;
      }
    }

    const columns = [
      { label: "DESCRIPTION", width: 190, align: "left" },
      { label: "ORDER / TABLE", width: 108, align: "left" },
      { label: "QTY", width: 36, align: "center" },
      { label: "RATE", width: 70, align: "right" },
      { label: "AMOUNT", width: 95, align: "right" }
    ];

    function drawTableHeader() {
      const headerHeight = 27;
      let columnX = margin;
      doc.roundedRect(margin, cursorY, contentWidth, headerHeight, 5).fill(colors.terracotta);
      for (const column of columns) {
        doc.fillColor("#FFF8EB").font("Helvetica-Bold").fontSize(7.5).text(column.label, columnX + 8, cursorY + 9, { width: column.width - 16, align: column.align, characterSpacing: .55 });
        columnX += column.width;
      }
      cursorY += headerHeight;
    }

    function addPageForItems() {
      doc.addPage();
      drawBrandHeader(true);
      drawTableHeader();
    }

    function drawItemRow(order, item, rowIndex) {
      const itemText = item.name || "Menu item";
      const orderText = `${order.orderCode}\nTable ${order.tableId}`;
      const itemHeight = doc.font("Helvetica-Bold").fontSize(9.4).heightOfString(itemText, { width: columns[0].width - 16, lineGap: 2 });
      const orderHeight = doc.font("Helvetica").fontSize(7.8).heightOfString(orderText, { width: columns[1].width - 16, lineGap: 2 });
      const rowHeight = Math.max(42, Math.max(itemHeight, orderHeight) + 18);
      if (cursorY + rowHeight > pageHeight - 218) addPageForItems();

      if (rowIndex % 2 === 0) doc.rect(margin, cursorY, contentWidth, rowHeight).fill("#FFFDF9");
      let columnX = margin;
      doc.fillColor(colors.ink).font("Helvetica-Bold").fontSize(9.4).text(itemText, columnX + 8, cursorY + 10, { width: columns[0].width - 16, lineGap: 2 });
      columnX += columns[0].width;
      doc.fillColor(colors.muted).font("Helvetica").fontSize(7.8).text(orderText, columnX + 8, cursorY + 10, { width: columns[1].width - 16, lineGap: 2 });
      columnX += columns[1].width;
      doc.fillColor(colors.ink).font("Helvetica-Bold").fontSize(9).text(String(item.qty), columnX + 6, cursorY + 15, { width: columns[2].width - 12, align: "center" });
      columnX += columns[2].width;
      doc.font("Helvetica").fontSize(8.5).text(invoiceMoney(item.unitPrice), columnX + 6, cursorY + 15, { width: columns[3].width - 12, align: "right" });
      columnX += columns[3].width;
      doc.font("Helvetica-Bold").fontSize(8.5).text(invoiceMoney(item.unitPrice * item.qty), columnX + 6, cursorY + 15, { width: columns[4].width - 12, align: "right" });
      doc.strokeColor(colors.line).lineWidth(.6).moveTo(margin, cursorY + rowHeight).lineTo(margin + contentWidth, cursorY + rowHeight).stroke();
      cursorY += rowHeight;
    }

    function drawSummary() {
      const summaryHeight = bill.discountApplied ? 182 : 158;
      if (cursorY + summaryHeight > pageHeight - 62) {
        doc.addPage();
        drawBrandHeader(true);
      }
      const summaryWidth = 232;
      const summaryX = pageWidth - margin - summaryWidth;
      doc.roundedRect(summaryX, cursorY + 18, summaryWidth, summaryHeight, 9).fill(colors.espresso);
      doc.fillColor("#F7E5B8").font("Helvetica-Bold").fontSize(8).text("PAYMENT SUMMARY", summaryX + 16, cursorY + 34, { characterSpacing: 1.05 });
      const rows = [
        ["Subtotal", invoiceMoney(bill.subtotal)],
        ["CGST", invoiceMoney(bill.taxTotal / 2)],
        ["SGST", invoiceMoney(bill.taxTotal / 2)]
      ];
      if (bill.discountApplied) rows.push(["Streak voucher", `- ${invoiceMoney(bill.discountApplied)}`]);
      let rowY = cursorY + 56;
      for (const [label, amount] of rows) {
        doc.fillColor("#F4E7D2").font("Helvetica").fontSize(8.8).text(label, summaryX + 16, rowY);
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(8.8).text(amount, summaryX + 16, rowY, { width: summaryWidth - 32, align: "right" });
        rowY += 19;
      }
      doc.strokeColor("#89614B").lineWidth(.7).moveTo(summaryX + 16, rowY - 3).lineTo(summaryX + summaryWidth - 16, rowY - 3).stroke();
      doc.fillColor("#F7E5B8").font("Helvetica-Bold").fontSize(10.2).text("TOTAL PAID", summaryX + 16, rowY + 10);
      doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(11.5).text(invoiceMoney(bill.finalPayable), summaryX + 16, rowY + 9, { width: summaryWidth - 32, align: "right" });
      doc.fillColor("#EAD7BD").font("Helvetica").fontSize(7.7).text(`Payment: ${bill.paymentMethod || "Pending"}`, summaryX + 16, rowY + 37);

      const noteX = margin;
      const noteWidth = contentWidth - summaryWidth - 26;
      doc.roundedRect(noteX, cursorY + 18, noteWidth, 84, 9).fillAndStroke(colors.parchment, colors.line);
      doc.fillColor(colors.terracotta).font("Helvetica-Bold").fontSize(8).text("THANK YOU FOR CHOOSING CAFÉ RASA", noteX + 16, cursorY + 35, { characterSpacing: .75 });
      doc.fillColor(colors.muted).font("Helvetica").fontSize(8.5).text("This is a computer-generated tax invoice. Please retain it for your records.", noteX + 16, cursorY + 52, { width: noteWidth - 32, lineGap: 2 });
    }

    drawBrandHeader();
    drawInfoCard(margin, "BILL TO", [
      { value: bill.userId?.name || "Customer", emphasis: true },
      { value: bill.userId?.email || "Email unavailable" },
      { value: bill.userId?.phone || "Phone unavailable" }
    ]);
    drawInfoCard(margin + (contentWidth + 14) / 2, "INVOICE DETAILS", [
      { value: bill.invoiceNumber, emphasis: true },
      { value: `Issued: ${invoiceDate(bill.createdAt)}` },
      { value: bill.paidAt ? `Paid: ${invoiceDate(bill.paidAt)}` : "Awaiting payment" }
    ]);
    cursorY += 124;
    drawTableHeader();
    let rowIndex = 0;
    for (const order of orders) {
      for (const item of order.items) {
        drawItemRow(order, item, rowIndex);
        rowIndex += 1;
      }
    }
    drawSummary();

    const range = doc.bufferedPageRange();
    for (let index = 0; index < range.count; index += 1) {
      doc.switchToPage(index);
      doc.strokeColor(colors.line).lineWidth(.6).moveTo(margin, pageHeight - 43).lineTo(pageWidth - margin, pageHeight - 43).stroke();
      doc.fillColor(colors.muted).font("Helvetica").fontSize(7.5).text("Café Rasa - Every Flavour, an Emotion", margin, pageHeight - 33);
      doc.text(`Page ${index + 1} of ${range.count}`, pageWidth - margin - 100, pageHeight - 33, { width: 100, align: "right" });
    }
    doc.end();
  });
}
