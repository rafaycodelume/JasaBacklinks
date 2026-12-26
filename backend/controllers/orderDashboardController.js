const Order = require("../models/Order");
const { sendOrderEmailsIfReady } = require("../utils/mailer");

const statuses = ["pending_payment", "paid_pending_details", "completed", "failed"];

exports.listOrders = async (req, res, next) => {
  try {
    const page = Math.max(1, Math.min(1000000, parseInt(req.query.page, 10) || 1));
    const limit = 25;
    const filter = {};
    if (req.query.status && req.query.status !== "all") {
      if (!statuses.includes(req.query.status)) {
        return res.status(400).json({ error: "Invalid order status." });
      }
      filter.status = req.query.status;
    }
    const search = String(req.query.search || "").trim().slice(0, 120);
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const match = { $regex: escaped, $options: "i" };
      filter.$or = ["id", "transactionId", "gatewayOrderId", "paymentMethod", "customer.fullName", "customer.email", "customer.targetUrls"].map((field) => ({ [field]: match }));
    }
    const [orders, total, summary] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Order.countDocuments(filter),
      Order.aggregate([{ $group: { _id: "$status", count: { $sum: 1 }, amount: { $sum: "$totalAmount" } } }]),
    ]);
    res.set("Cache-Control", "no-store");
    return res.json({ orders, total, page, pages: Math.max(1, Math.ceil(total / limit)), summary });
  } catch (error) {
    return next(error);
  }
};

exports.retryEmails = async (req, res, next) => {
  try {
    const order = await Order.findOne({ id: req.params.id, status: "completed" });
    if (!order || !order.customer?.email) {
      return res.status(404).json({ error: "Completed order with email not found." });
    }
    const sent = await sendOrderEmailsIfReady(order);
    if (!sent) {
      return res.status(502).json({ error: "Email delivery failed. Check Render mail configuration and logs." });
    }
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
};
